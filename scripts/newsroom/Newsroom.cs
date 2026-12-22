// A per-user WinForms host for the existing loopback newsroom. No JS-to-native bridge.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class Newsroom : Form {
    const string Title = "Khazendar Newsroom";
    readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill, AllowExternalDrop = false };
    readonly Process server = new Process();
    readonly TaskCompletionSource<string> ready = new TaskCompletionSource<string>();
    bool started, closing, done;

    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);

    [STAThread]
    static void Main() {
        bool first;
        using (var single = new Mutex(true, @"Local\Khazendar.Newsroom", out first)) {
            if (!first) {
                var current = Process.GetCurrentProcess();
                foreach (var p in Process.GetProcessesByName(current.ProcessName)) {
                    if (p.Id == current.Id || p.SessionId != current.SessionId) continue;
                    var hwnd = p.MainWindowHandle;
                    if (IsIconic(hwnd)) ShowWindow(hwnd, 9);
                    SetForegroundWindow(hwnd);
                }
                return;
            }
            SetProcessDPIAware();
            Application.EnableVisualStyles();
            Application.Run(new Newsroom());
        }
    }

    Newsroom() {
        Text = Title;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        var area = Screen.FromPoint(Cursor.Position).WorkingArea;
        Size = new Size(Math.Min(area.Width, 1480), Math.Min(area.Height, 980));
        MinimumSize = new Size(420, 480);
        Controls.Add(view);
        Shown += Start;
        FormClosing += RequestClose;
        FormClosed += delegate {
            if (started) server.StandardInput.Close();
            server.Dispose();
        };
    }

    async void Start(object sender, EventArgs args) {
        try {
            var install = Application.StartupPath;
            var root = File.ReadAllText(Path.Combine(install, "workspace.txt")).Trim();
            var node = File.ReadAllText(Path.Combine(install, "node.txt")).Trim();
            if (!File.Exists(Path.Combine(root, "scripts", "control-room.mjs")) || !File.Exists(node))
                throw new IOException("Run OPEN_CONTROL_ROOM.cmd from the Khazendar folder again.");
            server.StartInfo = new ProcessStartInfo(node, "scripts/control-room.mjs --desktop") {
                WorkingDirectory = root, CreateNoWindow = true, UseShellExecute = false,
                RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8
            };
            server.EnableRaisingEvents = true;
            server.OutputDataReceived += OnLine;
            server.ErrorDataReceived += delegate { }; // Drain without retaining potentially private output.
            server.Exited += delegate {
                if (IsDisposed || !IsHandleCreated) return;
                BeginInvoke(new Action(delegate {
                    if (!closing) MessageBox.Show(this, "The local server stopped. Check Node.js and the project dependencies.", Title);
                    done = true;
                    Close();
                }));
            };
            started = server.Start();
            server.BeginOutputReadLine();
            server.BeginErrorReadLine();
            if (await Task.WhenAny(ready.Task, Task.Delay(30000)) != ready.Task)
                throw new TimeoutException("The local server did not start in time.");
            string home = await ready.Task;
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(install, "Profile"));
            await view.EnsureCoreWebView2Async(environment);
            var browser = view.CoreWebView2;
            browser.Settings.IsWebMessageEnabled = false;
            browser.Settings.AreHostObjectsAllowed = false;
            browser.Settings.IsPasswordAutosaveEnabled = false;
            browser.Settings.IsGeneralAutofillEnabled = false;
            browser.Settings.AreDevToolsEnabled = false;
            browser.Settings.AreDefaultContextMenusEnabled = false;
            browser.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e) {
                if (e.Uri == home || e.Uri.StartsWith(home + "#", StringComparison.Ordinal)) return;
                e.Cancel = true;
                if (e.IsUserInitiated) OpenExternal(e.Uri);
            };
            browser.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e) {
                e.Handled = true;
                if (e.IsUserInitiated) OpenExternal(e.Uri);
            };
            browser.PermissionRequested += delegate(object s, CoreWebView2PermissionRequestedEventArgs e) {
                e.State = CoreWebView2PermissionState.Deny;
            };
            browser.DownloadStarting += delegate(object s, CoreWebView2DownloadStartingEventArgs e) { e.Cancel = true; };
            browser.Navigate(home);
        } catch (Exception ex) {
            if (IsDisposed || closing) return;
            MessageBox.Show(this, ex.Message + "\nYou can also use npm run control in the project folder.", Title);
            Close();
        }
    }

    void OnLine(object sender, DataReceivedEventArgs e) {
        if (e.Data == null || IsDisposed) return;
        var address = Regex.Match(e.Data, @"control room: (http://127\.0\.0\.1:\d+/)$");
        if (address.Success) ready.TrySetResult(address.Groups[1].Value);
        if (e.Data == "busy") BeginInvoke(new Action(delegate {
            closing = false;
            Say("The newsroom is still working. Press Stop, or close the window again when it finishes.");
        }));
    }

    // A note at the foot of the desk's own page, never a box to click away (the owner, 2026-12-20: "it gives me pop ups
    // which i have to click ok on"). Host to page only; the page still has no way to reach this program.
    void Say(string text) {
        var browser = view.CoreWebView2;
        if (browser == null) { MessageBox.Show(this, text, Title); return; }
        var quoted = "\"" + text.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n") + "\"";
        browser.ExecuteScriptAsync("window.deskSay && deskSay(" + quoted + ")");
    }

    void OpenExternal(string value) {
        Uri url;
        if (!Uri.TryCreate(value, UriKind.Absolute, out url)) return;
        if (url.Scheme != "https" && url.Scheme != "http" && url.Scheme != "mailto") return;
        try { Process.Start(new ProcessStartInfo(url.AbsoluteUri) { UseShellExecute = true }); }
        catch { Say("Windows could not open this link."); }
    }

    void RequestClose(object sender, FormClosingEventArgs e) {
        if (done || !started || server.HasExited || e.CloseReason == CloseReason.WindowsShutDown) return;
        e.Cancel = true;
        if (closing) return;
        closing = true;
        try { server.StandardInput.WriteLine("close"); }
        catch (IOException) { e.Cancel = false; }
    }
}
