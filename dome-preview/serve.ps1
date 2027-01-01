# Serveur local de prévisualisation (gère les "Range" pour l'audio) + surveillance du descriptif.
# À chaque enregistrement de descriptif-pyrobeats.txt, descriptif.json est régénéré (la page se met à jour seule).
# Lancer :  powershell -ExecutionPolicy Bypass -File serve.ps1      puis ouvrir http://localhost:8765/show.html
param([int]$Port = 8765)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Net;
using System.Threading;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
public static class Srv {
  public static void Start(string root, int port) {
    _port = port; var l = new HttpListener(); l.Prefixes.Add("http://localhost:" + port + "/"); l.Start();
    Console.WriteLine("Serveur sur http://localhost:" + port + "/  (racine : " + root + ")");
    var th = new Thread(() => { while (true) { var c = l.GetContext(); ThreadPool.QueueUserWorkItem(_ => Handle(c, root)); } });
    th.IsBackground = true; th.Start();
  }
  static readonly object Lock = new object();
  // fenêtres de navigateur connectées (id -> dernier signe de vie, ms) : le serveur s'arrête quand la dernière est fermée
  static readonly Dictionary<string, long> _wins = new Dictionary<string, long>(); static bool _winSeen = false; static long _lastGone = 0;
  static long NowMs() { return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds; }
  static bool Busy() { try { return (_an != null && !_an.HasExited) || (_yt != null && !_yt.HasExited) || (_rec != null && !_rec.HasExited) || (_ti != null && !_ti.HasExited) || _aiOn; } catch (Exception) { return false; } }
  public static bool ShouldQuit() {
    lock (_wins) {
      long now = NowMs(); var old = new List<string>(); foreach (var kv in _wins) if (now - kv.Value > 600000) old.Add(kv.Key);   // onglet figé ou planté : oublié au bout de 10 min
      foreach (var k in old) { _wins.Remove(k); _lastGone = now; }
      return _winSeen && _wins.Count == 0 && now - _lastGone > 6000 && !Busy();   // 6 s de grâce : un rechargement de page ne ferme pas le serveur ; jamais pendant une analyse, un rendu ou un téléchargement
    }
  }
  static string MixFile(string root, string dir, string name) {
    dir = (dir ?? "").Replace("/", "\\").Trim(); if (dir == "" || dir == ".") dir = "";
    string full = Path.GetFullPath(Path.Combine(Path.Combine(root, dir), Path.GetFileName(name ?? "")));
    if (!full.StartsWith(root)) throw new Exception("chemin refusé");
    return full;
  }
  static string SavePhase(string body, string root, string dir, string txt) {
    // corps : "<début en s>\n<kind: tech|desc|son>\n<texte>"
    string[] parts = body.Replace("\r", "").Split(new char[] { '\n' }, 3);
    if (parts.Length < 3) return "bad request";
    int startSec; if (!int.TryParse(parts[0].Trim(), out startSec)) return "bad start";
    string kind = parts[1].Trim(); string text = parts[2];
    if (kind != "tech" && kind != "desc" && kind != "son" && kind != "title") return "bad kind";
    lock (Lock) {
      string tn = Path.GetFileName(txt ?? ""); if (!tn.StartsWith("descriptif-") || !tn.EndsWith(".txt")) return "fichier refusé";
      string path = MixFile(root, dir, tn);
      var lines = new List<string>(File.ReadAllLines(path, Encoding.UTF8));
      var hdr = new Regex(@"^\[(\d{1,2}):(\d{2})\s*=>");
      int h = -1;
      for (int i = 0; i < lines.Count; i++) { var m = hdr.Match(lines[i]); if (m.Success && int.Parse(m.Groups[1].Value) * 60 + int.Parse(m.Groups[2].Value) == startSec) { h = i; break; } }
      if (h < 0) return "phase introuvable";
      if (kind == "title") {   // sous-titre de la phase : texte de la ligne d'en-tête, après [début => fin] et un éventuel {numéro}
        var tm = Regex.Match(lines[h], @"^(\[\d{1,2}:\d{2}\s*=>\s*\d{1,2}:\d{2}\]\s*)(\{[0-9]+(?:[a-z][0-9]*)*\}\s*)?(.*)$");
        string nt = text.Replace("\n", " ").Trim(); if (!tm.Success) return "en-tête illisible"; if (nt.Length == 0) return "titre vide";
        lines[h] = tm.Groups[1].Value + tm.Groups[2].Value + nt;
        File.Copy(path, Path.ChangeExtension(path, ".bak.txt"), true); File.WriteAllLines(path, lines, new UTF8Encoding(false)); return "ok";
      }
      int e = h + 1;
      while (e < lines.Count && !hdr.IsMatch(lines[e]) && !Regex.IsMatch(lines[e], @"^=+\s*$") && !lines[e].StartsWith("Questions") && !lines[e].StartsWith("**CHAPITRE") && !Regex.IsMatch(lines[e], @"PARTIR D.ICI")) e++;
      // classe chaque ligne : sub / event / blank / tech / son / desc
      var keep = new List<string>(); var kinds = new List<string>(); int firstOfKind = -1; bool inEvent = false;
      for (int i = h + 1; i < e; i++) {
        string l = lines[i]; string k;
        if (l.Trim() == "") { inEvent = false; k = "blank"; }
        else if (Regex.IsMatch(l, @"^\s+-\s+\[")) k = "sub";
        else if (Regex.IsMatch(l, @"^\*\d{1,2}:\d{2}")) { inEvent = true; k = "event"; }
        else if (inEvent) k = "event";
        else if (Regex.IsMatch(l, @"^\*\*.+\*\*\s*$")) k = "tech";
        else if (Regex.IsMatch(l, @"^_.+_\s*$") || Regex.IsMatch(l, @"^\(Son")) k = "son";
        else k = "desc";
        if (k == kind) { if (firstOfKind < 0) firstOfKind = keep.Count; continue; }   // lignes de ce type : remplacées
        keep.Add(l); kinds.Add(k);
      }
      int insertAt;
      if (firstOfKind >= 0) insertAt = firstOfKind;
      else {
        // ordre : tech, desc, son -> après la dernière ligne d'un type précédent
        string[] order = { "desc", "tech", "son" }; int rank = Array.IndexOf(order, kind); insertAt = 0;
        for (int i = 0; i < keep.Count; i++) { int r = Array.IndexOf(order, kinds[i]); if (r >= 0 && r < rank) insertAt = i + 1; }
      }
      var add = new List<string>();
      foreach (var ln in text.Split('\n')) {
        var t = ln.Trim(); if (t.Length == 0) continue;
        if (kind == "tech") { t = Regex.Replace(t, @"^\*\*|\*\*$", "").Trim(); add.Add("**" + t + "**"); }
        else if (kind == "son") { t = Regex.Replace(t, @"^_|_$", "").Trim(); add.Add("_" + t + "_"); }
        else add.Add(t);
      }
      keep.InsertRange(insertAt, add);
      var outLines = new List<string>(lines.GetRange(0, h + 1)); outLines.AddRange(keep); outLines.AddRange(lines.GetRange(e, lines.Count - e));
      File.Copy(path, Path.ChangeExtension(path, ".bak.txt"), true);
      File.WriteAllLines(path, outLines, new UTF8Encoding(false));
    }
    return "ok";
  }
  static string MixDir(string root, string dir) {
    dir = (dir ?? "").Replace("/", "\\").Trim(); if (dir == "" || dir == ".") dir = "";
    string full = Path.GetFullPath(Path.Combine(root, dir)); if (!full.StartsWith(root)) throw new Exception("chemin refusé"); return full;
  }
  // Clean My Prompt : rapport d'une phase (clean/phase-<début en s>.json)
  static string SaveClean(string body, string root, string dir, string phase) {
    body = body.Replace("\r", "").Trim(); if (body.Length == 0 || body.Length > 20000 || !body.StartsWith("{")) return "bad request";
    if (!Regex.IsMatch(phase ?? "", @"^\d{1,6}$")) return "bad phase";
    lock (Lock) { string d = Path.Combine(MixDir(root, dir), "clean"); Directory.CreateDirectory(d); File.WriteAllText(Path.Combine(d, "phase-" + phase + ".json"), body, new UTF8Encoding(false)); }
    return "ok";
  }
  // Clean My Prompt : restaure le descriptif, fxmap.js et events-timing.json depuis clean/backups/<id>/
  static string UndoClean(string root, string dir, string id, string txt) {
    if (!Regex.IsMatch(id ?? "", @"^[A-Za-z0-9_\-]{3,60}$")) return "bad id";
    lock (Lock) {
      string md = MixDir(root, dir), bk = Path.Combine(md, "clean", "backups", id); if (!Directory.Exists(bk)) return "sauvegarde introuvable";
      string tn = Path.GetFileName(txt ?? ""); int n = 0;
      foreach (string name in new string[] { tn, "fxmap.js", "events-timing.json", "layers.js", "layers-plan.json", "curves.json", "graphs.json", "CONTEXT.md" }) {
        if (name == "") continue; if (name == tn && (!tn.StartsWith("descriptif-") || !tn.EndsWith(".txt"))) continue;
        string src = Path.Combine(bk, name); if (File.Exists(src)) { File.Copy(src, Path.Combine(md, name), true); n++; }
      }
      return n > 0 ? "ok" : "rien à restaurer";
    }
  }
  static string SaveEvt(string body, string root, string dir) {
    body = body.Replace("\r", "").Replace("\n", " ").Trim();
    if (body.Length == 0 || body.Length > 400000 || !body.StartsWith("{")) return "bad request";
    lock (Lock) { File.WriteAllText(MixFile(root, dir, "events-timing.json"), body, new UTF8Encoding(false)); }
    return "ok";
  }
  static string AppendPrompt(string body, string root, string dir) {
    body = body.Replace("\r", "").Replace("\n", " ").Trim();
    if (body.Length == 0 || body.Length > 8000 || !body.StartsWith("{")) return "bad request";
    lock (Lock) { File.AppendAllText(MixFile(root, dir, "prompts.jsonl"), body + "\n", new UTF8Encoding(false)); }
    return "ok";
  }  static string Mime(string p) {
    switch (Path.GetExtension(p).ToLower()) {
      case ".html": return "text/html; charset=utf-8"; case ".js": return "text/javascript; charset=utf-8";
      case ".json": return "application/json; charset=utf-8"; case ".css": return "text/css";
      case ".mp3": return "audio/mpeg"; case ".txt": return "text/plain; charset=utf-8";
      case ".png": return "image/png"; case ".gif": return "image/gif"; case ".webm": return "video/webm"; case ".mp4": return "video/mp4";
      default: return "application/octet-stream"; }
  }
  // ---------- Versions de l'outil (publish / update) : opérations Git sur le dépôt de l'outil (dossier parent de dome-preview) ----------
  static string GitExe() {
    foreach (var p in new string[] { @"C:\Program Files\Git\cmd\git.exe", @"C:\Program Files (x86)\Git\cmd\git.exe", Environment.GetEnvironmentVariable("LOCALAPPDATA") + @"\Programs\Git\cmd\git.exe" }) if (File.Exists(p)) return p;
    return "git";
  }
  static string RepoRoot(string root) { return Path.GetFullPath(Path.Combine(root, "..")); }
  static string Git(string repo, string args, out int code, bool all = false) {   // réponse seule quand tout va bien (un avertissement ne doit pas passer pour une valeur) ; all : avec les messages, pour un journal ; en erreur : tout
    var psi = new System.Diagnostics.ProcessStartInfo(GitExe(), args);
    psi.WorkingDirectory = repo; psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardOutput = true; psi.RedirectStandardError = true;
    psi.StandardOutputEncoding = Encoding.UTF8; psi.StandardErrorEncoding = Encoding.UTF8;
    psi.EnvironmentVariables["GIT_TERMINAL_PROMPT"] = "0"; psi.EnvironmentVariables["GIT_SSH_COMMAND"] = "ssh -o BatchMode=yes";
    using (var p = System.Diagnostics.Process.Start(psi)) {
      var er = p.StandardError.ReadToEndAsync(); string o = p.StandardOutput.ReadToEnd(); p.WaitForExit(180000); code = p.ExitCode;
      return (code == 0 && !all ? o : o + Regex.Replace(er.Result, @"(?m)^(warning: (in the working copy|LF will|CRLF will)|The file will have its original).*\r?\n?", "")).Trim();
    }
  }
  static string OfficialRemote(string repo) {   // seul le dépôt officiel de l'outil est accepté (jamais une adresse venue de la page)
    int c; string rem = Git(repo, "remote get-url origin", out c);
    if (c != 0 || !Regex.IsMatch(rem, @"vicbess/ANIMADOME(\.git)?$")) return null; return rem;
  }
  static string Json(string s) { return "\"" + Regex.Replace((s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "").Replace("\n", "\\n").Replace("\t", " ").Replace("\b", ""), "[\\x00-\\x1f]", "") + "\""; }   // les caractères de contrôle des journaux (couleurs, retours) rendraient la réponse illisible
  static string Versions(string root) {
    lock (Lock) {
      string repo = RepoRoot(root); int c; string rem = OfficialRemote(repo); if (rem == null) return "{\"error\":\"dépôt distant inattendu\"}";
      string branch = Git(repo, "rev-parse --abbrev-ref HEAD", out c);
      string fetch = Git(repo, "fetch origin --tags --force --quiet", out c); string warn = c != 0 ? fetch : "";
      string cur = Git(repo, "describe --tags --exact-match HEAD", out c); if (c != 0) cur = "";
      string dirty = Git(repo, "status --porcelain", out c);
      string list = Git(repo, "for-each-ref --sort=-creatordate \"--format=%(refname:short)|%(creatordate:short)|%(contents:subject)\" \"refs/tags/v*\"", out c);
      var sb = new StringBuilder("[");
      foreach (var ln in list.Split(new char[] { '\n' }, StringSplitOptions.RemoveEmptyEntries)) {
        var f = ln.Trim().Split(new char[] { '|' }, 3); if (f.Length < 3 || !Regex.IsMatch(f[0], @"^v\d+\.\d+\.\d+$")) continue;
        if (sb.Length > 1) sb.Append(","); sb.Append("{\"v\":" + Json(f[0]) + ",\"date\":" + Json(f[1]) + ",\"note\":" + Json(f[2]) + "}");
      }
      sb.Append("]");
      return "{\"branch\":" + Json(branch) + ",\"current\":" + Json(cur) + ",\"dirty\":" + (dirty.Length > 0 ? "true" : "false") + ",\"warn\":" + Json(warn) + ",\"versions\":" + sb + "}";
    }
  }
  static string Publish(string body, string root) {
    string[] parts = body.Replace("\r", "").Split(new char[] { '\n' }, 2);
    string ver = parts[0].Trim(), notes = parts.Length > 1 ? parts[1].Trim() : "";
    if (!Regex.IsMatch(ver, @"^\d{1,3}\.\d{1,3}\.\d{1,3}$")) return "KO version invalide (attendu : 1.0.0)";
    if (notes.Length > 4000) return "KO notes trop longues";
    lock (Lock) {
      string repo = RepoRoot(root); int c; var log = new StringBuilder();
      if (OfficialRemote(repo) == null) return "KO dépôt distant inattendu";
      string br = Git(repo, "rev-parse --abbrev-ref HEAD", out c); if (c != 0 || br == "HEAD") return "KO HEAD détaché : revenir sur une branche avant de publier";
      try {   // contrôle léger : show.html doit être la page générée à partir du template actuel
        string tpl = File.ReadAllText(Path.Combine(root, "show.template.html"), Encoding.UTF8), geo = File.ReadAllText(Path.Combine(root, "dome-geometry.json"), Encoding.UTF8), pg = File.ReadAllText(Path.Combine(root, "show.html"), Encoding.UTF8);
        if (tpl.Replace("\r\n", "\n").Replace("/*DOME_JSON*/", geo.Replace("\r\n", "\n")) != pg.Replace("\r\n", "\n")) return "KO show.html n'est pas à jour par rapport à show.template.html : lance dome-preview\\build.ps1 puis recommence.";
      } catch (Exception ex1) { return "KO contrôle de la page impossible : " + ex1.Message; }
      string ex = Git(repo, "ls-remote --tags origin refs/tags/v" + ver, out c); if (c != 0) return "KO connexion à GitHub impossible :\n" + ex; if (ex.Length > 0) return "KO la version v" + ver + " existe déjà sur GitHub";
      Git(repo, "tag -d v" + ver, out c);   // étiquette locale restée d'un essai précédent
      string date = DateTime.Now.ToString("yyyy-MM-dd");
      File.WriteAllText(Path.Combine(root, "version.json"), "{\"version\":\"" + ver + "\",\"date\":\"" + date + "\"}\n", new UTF8Encoding(false));
      string cl = Path.Combine(repo, "CHANGELOG.md"); string old = File.Exists(cl) ? File.ReadAllText(cl, Encoding.UTF8) : "# Changelog\n\n";
      string entry = "## v" + ver + " — " + date + "\n\n" + (notes == "" ? "(pas de notes)" : notes) + "\n\n";
      old = Regex.Replace(old.Replace("\r\n", "\n"), @"(?ms)^## v" + Regex.Escape(ver) + @" — .*?(?=^## |\z)", "");   // essai précédent dont l'envoi avait échoué : son entrée est remplacée
      int ix = old.IndexOf("\n## "); string nw = ix >= 0 ? old.Substring(0, ix + 1) + entry + old.Substring(ix + 1) : old.TrimEnd() + "\n\n" + entry;
      File.WriteAllText(cl, nw, new UTF8Encoding(false));
      string msg = Path.Combine(Path.GetTempPath(), "animadome-msg-" + Guid.NewGuid().ToString("N") + ".txt");
      File.WriteAllText(msg, "Version " + ver + "\n\n" + notes + "\n", new UTF8Encoding(false));
      try {
        Func<string, bool> step = (a) => { string o = Git(repo, a, out c, true); log.AppendLine("> git " + (a.Length > 70 ? a.Substring(0, 70) + "…" : a)); if (o.Length > 0) log.AppendLine(o); return c == 0; };
        if (!step("add -A")) return "KO\n" + log;
        string st = Git(repo, "status --porcelain", out c);
        if (st.Length > 0 && !step("commit -F \"" + msg + "\"")) return "KO\n" + log;
        if (!step("push origin HEAD")) return "KO\n" + log;
        if (!step("tag -a v" + ver + " -F \"" + msg + "\"")) return "KO\n" + log;
        if (!step("push origin v" + ver)) return "KO\n" + log;
        try { File.WriteAllText(Path.Combine(root, "release-notes-next.md"), ""); } catch { }   // les notes pré-remplies ont servi : on repart de zéro
        log.AppendLine("Version v" + ver + " publiée (branche " + br + ").");
        return "OK\n" + log;
      } finally { try { File.Delete(msg); } catch { } }
    }
  }
  static string Update(string body, string root) {
    string ver = body.Trim().TrimStart('v', 'V');
    if (!Regex.IsMatch(ver, @"^\d{1,3}\.\d{1,3}\.\d{1,3}$")) return "KO version invalide";
    lock (Lock) {
      string repo = RepoRoot(root); int c; var log = new StringBuilder();
      if (OfficialRemote(repo) == null) return "KO dépôt distant inattendu";
      string st = Git(repo, "status --porcelain", out c);
      if (st.Length > 0) return "KO des modifications locales de l'outil ne sont pas publiées : publie-les ou annule-les avant de changer de version.\n" + st;
      string f = Git(repo, "fetch origin --tags --force --quiet", out c); if (c != 0) return "KO connexion à GitHub impossible :\n" + f;
      Git(repo, "rev-parse -q --verify refs/tags/v" + ver, out c); if (c != 0) return "KO version v" + ver + " introuvable";
      string oldHead = Git(repo, "rev-parse HEAD", out c);
      string o = Git(repo, "switch --detach v" + ver, out c, true); log.AppendLine(o);
      if (c != 0) return "KO\n" + log;
      bool okFiles = File.Exists(Path.Combine(root, "serve.ps1")) && File.Exists(Path.Combine(root, "version.json")) && File.Exists(Path.Combine(root, "show.html")) && File.ReadAllText(Path.Combine(root, "show.html"), Encoding.UTF8).Contains("<!doctype html>");
      if (!okFiles && oldHead.Length >= 7) { Git(repo, "switch --detach " + oldHead, out c); return "KO la version v" + ver + " est incomplète : l'ancienne version a été rétablie."; }
      log.AppendLine("Version v" + ver + " installée. Relance le serveur (ferme sa fenêtre puis RUN_ANIMADOME) et recharge la page.");
      return "OK\n" + log;
    }
  }
  // ---------- Récupération du dépôt des mix (pull) sans jamais laisser le dossier à moitié fusionné ----------
  static bool PullMix(string mixes, string own, StringBuilder log) {   // own : début du chemin des fichiers que l'on publie (la version qu'on vient d'exporter l'emporte)
    int c, c2; string gd = Path.Combine(mixes, ".git"), at = Path.Combine(gd, "info", "attributes");
    Func<bool> mid = () => Directory.Exists(Path.Combine(gd, "rebase-merge")) || Directory.Exists(Path.Combine(gd, "rebase-apply"));
    if (mid()) { log.AppendLine("Une fusion commencée à la main est en cours dans le dossier mixes : termine-la (git rebase --continue) ou annule-la (git rebase --abort), puis recommence."); return false; }
    string rule = "CONTEXT.md merge=union"; string cur = File.Exists(at) ? File.ReadAllText(at) : "";   // mêmes lignes de CONTEXT.md changées des deux côtés : les deux versions sont gardées
    if (!cur.Contains(rule)) { Directory.CreateDirectory(Path.GetDirectoryName(at)); File.WriteAllText(at, (cur.Length > 0 ? cur.TrimEnd() + "\n" : "") + rule + "\n", new UTF8Encoding(false)); }
    string s0 = Git(mixes, "rev-parse -q --verify refs/stash", out c2); if (c2 != 0) s0 = "";
    string o = Git(mixes, "pull --rebase --autostash origin main", out c, true); log.AppendLine("> git pull --rebase --autostash origin main"); if (o.Length > 0) log.AppendLine(o);
    for (int k = 0; k < 20 && c != 0 && mid() && own != ""; k++) {   // conflit sur mes propres publications (publiées depuis un autre ordinateur) : la mienne, plus récente, l'emporte
      string[] bad = Git(mixes, "diff --name-only --diff-filter=U", out c2).Split(new char[] { '\n' }, StringSplitOptions.RemoveEmptyEntries); if (bad.Length == 0 || !Array.TrueForAll(bad, x => x.Trim().StartsWith(own))) break;
      foreach (string b in bad) { Git(mixes, "checkout --theirs -- \"" + b.Trim() + "\"", out c2); Git(mixes, "add -- \"" + b.Trim() + "\"", out c2); }
      o = Git(mixes, "-c core.editor=true rebase --continue", out c, true); if (o.Length > 0) log.AppendLine(o);
    }
    if (c != 0) {
      string files = mid() ? Git(mixes, "diff --name-only --diff-filter=U", out c2).Replace("\n", ", ") : "";
      if (mid()) { Git(mixes, "rebase --abort", out c2); log.AppendLine("Conflit : toi et quelqu'un d'autre avez changé les mêmes lignes (" + files + "). Rien n'est perdu ni envoyé : le dossier est revenu à ton état, à fusionner à la main ou par l'IA."); }
      else log.AppendLine("GitHub injoignable ou récupération refusée : rien n'est perdu, recommence plus tard."); return false;
    }
    string s1 = Git(mixes, "rev-parse -q --verify refs/stash", out c2); if (c2 == 0 && s1 != s0) {   // mise de côté non reprise : mes fichiers pas encore publiés et ceux reçus se contredisent : les miens restent, sans marqueurs de conflit
      foreach (string b in Git(mixes, "diff --name-only stash@{0}^1 stash@{0}", out c2).Split(new char[] { '\n' }, StringSplitOptions.RemoveEmptyEntries)) Git(mixes, "checkout stash@{0} -- \"" + b.Trim() + "\"", out c2);
      Git(mixes, "reset -q", out c2); log.AppendLine("Certains de tes fichiers ont aussi été changés sur GitHub : les tiens sont gardés tels quels.");
    }
    return true;
  }
  // ---------- Publication des phases d'un mix : fichier mixes/<mix>/publish/<utilisateur>_phases.json, commit + push dans le dépôt des mix ----------
  static string PublishPhases(string body, string root, string mix) {
    if (!Regex.IsMatch(mix ?? "", @"^[A-Za-z0-9_-]{1,40}$")) return "KO mix invalide";
    string[] parts = body.Split(new char[] { '\n' }, 2); string user = parts[0].Trim(), json = parts.Length > 1 ? parts[1] : "";
    if (!Regex.IsMatch(user, @"^[A-Za-z0-9_-]{2,30}$")) return "KO nom d'utilisateur invalide (2 à 30 caractères : lettres, chiffres, - et _)";
    if (json.Length < 2 || json.Length > 6000000 || !json.TrimStart().StartsWith("{")) return "KO données invalides";
    lock (Lock) {
      string mixes = Path.Combine(root, "mixes"), mdir = Path.Combine(mixes, mix); int c; var log = new StringBuilder();
      if (!Directory.Exists(mdir)) return "KO mix introuvable";
      if (!Directory.Exists(Path.Combine(mixes, ".git"))) return "KO le dossier mixes n'est pas un dépôt Git";
      string rem = Git(mixes, "remote get-url origin", out c); if (c != 0 || !Regex.IsMatch(rem, @"vicbess/MIX_Animadome(\.git)?$")) return "KO dépôt des mix inattendu : " + rem;
      string dir = Path.Combine(mdir, "publish"); Directory.CreateDirectory(dir);
      string rel = mix + "/publish/" + user + "_phases.json";
      File.WriteAllText(Path.Combine(dir, user + "_phases.json"), json.Replace("\r", "") + "\n", new UTF8Encoding(false));
      Func<string, bool> step = (a) => { string o = Git(mixes, a, out c, true); log.AppendLine("> git " + (a.Length > 80 ? a.Substring(0, 80) + "…" : a)); if (o.Length > 0) log.AppendLine(o); return c == 0; };
      RunPs(root, "ambi.ps1", "-Do share -Mix " + mix + " -User " + user, 120000);   // carte visuelle d'ambisonie : publiée avec les phases
      string ambiRel = mix + "/publish/" + user + "_ambi.js"; bool hasAmbi = File.Exists(Path.Combine(dir, user + "_ambi.js"));
      string ctxRel = mix + "/CONTEXT.md"; bool hasCtx = File.Exists(Path.Combine(mdir, "CONTEXT.md")); string paths = "\"" + rel + "\"" + (hasCtx ? " \"" + ctxRel + "\"" : "") + (hasAmbi ? " \"" + ambiRel + "\"" : "");   // le contexte du mix est publié avec les phases
      if (!step("add " + paths)) return "KO\n" + log;
      string st = Git(mixes, "status --porcelain -- " + paths, out c);
      if (st.Length == 0) {   // rien de neuf : reste-t-il une publication enregistrée ici mais jamais arrivée sur GitHub (envoi coupé) ?
        string nb = Git(mixes, "rev-list --count origin/main..HEAD -- " + paths, out c);
        if (c == 0 && nb == "0") { log.AppendLine("Aucune modification depuis la dernière publication : rien à envoyer."); return "OK\n" + log; }
        log.AppendLine("Reprise d'une publication qui n'avait pas pu être envoyée.");
      } else if (!step("commit -m \"Phases " + mix + " (" + user + ")\" -- " + paths)) return "KO\n" + log;
      if (!PullMix(mixes, mix + "/publish/" + user + "_", log)) return "KO\n" + log;
      if (!step("push origin HEAD")) return "KO\n" + log;
      log.AppendLine("Phases publiées : " + rel + (hasAmbi ? " (avec la carte d'ambisonie)" : ""));
      return "OK\n" + log;
    }
  }
  static string WhoAmI(string root) { int c; string n = Git(RepoRoot(root), "config user.name", out c); return c == 0 ? n : ""; }
  // ---------- Récupération d'une phase : liste des publications (avec pull optionnel) et enregistrement de fichiers de mix autorisés ----------
  static string PublishList(string root, string mix, string pull) {
    if (!Regex.IsMatch(mix ?? "", @"^[A-Za-z0-9_-]{1,40}$")) return "{\"error\":\"mix invalide\"}";
    lock (Lock) {
      string mixes = Path.Combine(root, "mixes"), dir = Path.Combine(mixes, mix, "publish"); int c; string log = "";
      if (pull == "1") {
        string rem = Git(mixes, "remote get-url origin", out c); if (c != 0 || !Regex.IsMatch(rem, @"vicbess/MIX_Animadome(\.git)?$")) return "{\"error\":\"dépôt des mix inattendu\"}";
        var lg = new StringBuilder(); bool okP = PullMix(mixes, "", lg); log = lg.ToString(); if (!okP) return "{\"error\":\"git pull impossible\",\"log\":" + Json(log) + "}";
      }
      var sb = new StringBuilder("[");
      if (Directory.Exists(dir)) { var fs = Directory.GetFiles(dir, "*_phases.json"); Array.Sort(fs); foreach (var f in fs) { if (sb.Length > 1) sb.Append(","); sb.Append(Json(Path.GetFileName(f))); } }
      sb.Append("]"); return "{\"files\":" + sb + ",\"log\":" + Json(log) + "}";
    }
  }
  static string SaveMixFile(string body, string root, string mix, string name, string backup) {
    if (!Regex.IsMatch(mix ?? "", @"^[A-Za-z0-9_-]{1,40}$")) return "KO mix invalide";
    name = Path.GetFileName(name ?? ""); bool okName = name == "fxmap.js" || name == "events-timing.json" || name == "layers.js" || name == "layers-plan.json" || name == "curves.json" || name == "graphs.json" || name == "CONTEXT.md" || Regex.IsMatch(name, @"^descriptif-[A-Za-z0-9_-]+\.txt$");
    if (!okName) return "KO fichier refusé";
    if (!Regex.IsMatch(backup ?? "", @"^[A-Za-z0-9_-]{3,60}$")) return "KO identifiant de sauvegarde invalide";
    if (body == null || body.Length < 2) return "KO contenu vide pour " + name;
    if (body.Length > 3000000) return "KO contenu trop long pour " + name + " (" + body.Length + " caractères)";
    if (name == "events-timing.json" && !body.TrimStart().StartsWith("{")) return "KO contenu invalide";
    if (name == "fxmap.js" && !body.Contains("window.FXMAP")) return "KO contenu invalide";
    if (name == "layers.js" && body.IndexOf("window.LAYERS", StringComparison.Ordinal) < 0) return "KO layers.js ne contient pas window.LAYERS (début reçu : " + body.Substring(0, Math.Min(40, body.Length)).Replace("\n", " ") + ")";
    if (name == "layers-plan.json" && !body.TrimStart().StartsWith("{")) return "KO layers-plan.json ne commence pas par {";
    if (name == "curves.json" && !body.TrimStart().StartsWith("{")) return "KO curves.json ne commence pas par {";
    if (name == "graphs.json" && !body.TrimStart().StartsWith("{")) return "KO graphs.json ne commence pas par {";
    lock (Lock) {
      string md = Path.GetFullPath(Path.Combine(root, "mixes", mix)); if (!md.StartsWith(root) || !Directory.Exists(md)) return "KO mix introuvable";
      string target = Path.Combine(md, name), bk = Path.Combine(md, "clean", "backups", backup); Directory.CreateDirectory(bk);
      if (File.Exists(target) && !File.Exists(Path.Combine(bk, name))) File.Copy(target, Path.Combine(bk, name), false);
      File.WriteAllText(target, body, new UTF8Encoding(false)); return "OK";
    }
  }
  // ---------- Publications des autres, lues sur GitHub SANS toucher au dossier de travail : ls-remote (très léger) puis, seulement s'il y a du neuf, fetch + lecture en mémoire ----------
  static string _rSha = "", _rMix = "", _rJson = "";
  static string CtxJson(string mixes, string mix) {   // état de CONTEXT.md : version sur GitHub, version publiée localement (HEAD) et fichier actuel
    int c; string rp = mix + "/CONTEXT.md";
    string rr = Git(mixes, "rev-parse -q --verify \"origin/main:" + rp + "\"", out c); if (c != 0) rr = "";
    string hh = Git(mixes, "rev-parse -q --verify \"HEAD:" + rp + "\"", out c); if (c != 0) hh = "";
    string lp = Path.Combine(mixes, mix, "CONTEXT.md"), ll = ""; if (File.Exists(lp)) { ll = Git(mixes, "hash-object \"" + lp + "\"", out c); if (c != 0) ll = ""; }
    return "{\"remote\":" + Json(rr) + ",\"head\":" + Json(hh) + ",\"local\":" + Json(ll) + "}";
  }
  static string PublishRemote(string root, string mix, string known, bool force) {
    if (!Regex.IsMatch(mix ?? "", @"^[A-Za-z0-9_-]{1,40}$")) return "{\"error\":\"mix invalide\"}";
    lock (Lock) {
      string mixes = Path.Combine(root, "mixes"); int c;
      string rem = Git(mixes, "remote get-url origin", out c); if (c != 0 || !Regex.IsMatch(rem, @"vicbess/MIX_Animadome(\.git)?$")) return "{\"error\":\"dépôt des mix inattendu\"}";
      string ls = Git(mixes, "ls-remote origin refs/heads/main", out c); if (c != 0 || ls.Length < 40) return "{\"error\":\"GitHub injoignable\"}";
      string sha = ls.Substring(0, 40);
      if (!force && sha == (known ?? "")) return "{\"sha\":\"" + sha + "\",\"same\":true,\"ctx\":" + CtxJson(mixes, mix) + "}";
      if (sha != _rSha || mix != _rMix || force) {
        string f = Git(mixes, "fetch origin main --quiet", out c); if (c != 0) return "{\"error\":\"fetch impossible\",\"log\":" + Json(f) + "}";
        string names = Git(mixes, "ls-tree -r --name-only origin/main -- \"" + mix + "/publish/\"", out c);
        var sb = new StringBuilder("{\"sha\":\"" + sha + "\",\"files\":{"); bool first = true;
        foreach (var n in names.Split(new char[] { '\n' }, StringSplitOptions.RemoveEmptyEntries)) {
          string nm = n.Trim(); if (!Regex.IsMatch(nm, @"^" + Regex.Escape(mix) + @"/publish/[A-Za-z0-9_-]+_phases\.json$")) continue;
          string txt = Git(mixes, "show \"origin/main:" + nm + "\"", out c); if (c != 0 || !txt.TrimStart().StartsWith("{")) continue;
          if (!first) sb.Append(","); first = false; sb.Append(Json(Path.GetFileName(nm)) + ":" + Json(txt));
        }
        sb.Append("}}"); _rSha = sha; _rMix = mix; _rJson = sb.ToString();
      }
      return _rJson.Substring(0, _rJson.Length - 1) + ",\"ctx\":" + CtxJson(mixes, mix) + "}";
    }
  }
  // ---------- Fusion du CONTEXT.md d'un mix lors de la mise à jour d'une phase (fusion à 3 voies ; jamais d'écrasement silencieux) ----------
  static string Norm(string s) { return (s ?? "").Replace("\r\n", "\n").Trim(); }
  static string MergeContext(string root, string mix) {
    if (!Regex.IsMatch(mix ?? "", @"^[A-Za-z0-9_-]{1,40}$")) return "KO mix invalide";
    lock (Lock) {
      string mixes = Path.Combine(root, "mixes"); int c; string rem = Git(mixes, "remote get-url origin", out c);
      if (c != 0 || !Regex.IsMatch(rem, @"vicbess/MIX_Animadome(\.git)?$")) return "KO dépôt des mix inattendu";
      string rp = mix + "/CONTEXT.md", lp = Path.Combine(mixes, mix, "CONTEXT.md");
      string theirs = Git(mixes, "show \"origin/main:" + rp + "\"", out c); if (c != 0) return "OK pas de contexte publié par d'autres";
      if (!File.Exists(lp)) { File.WriteAllText(lp, theirs + "\n", new UTF8Encoding(false)); return "OK contexte récupéré"; }
      string ours = File.ReadAllText(lp, Encoding.UTF8), bv = ""; string mb = Git(mixes, "merge-base HEAD origin/main", out c);
      if (c == 0 && mb.Length >= 7) { string b = Git(mixes, "show \"" + mb + ":" + rp + "\"", out c); if (c == 0) bv = b; }
      if (Norm(ours) == Norm(theirs)) return "OK contexte déjà à jour";
      if (Norm(ours) == Norm(bv)) { File.WriteAllText(lp, theirs + "\n", new UTF8Encoding(false)); return "OK contexte mis à jour"; }
      if (Norm(theirs) == Norm(bv)) return "OK ton contexte est plus récent que celui des autres";
      string tmp = Path.Combine(Path.GetTempPath(), "animadome-ctx-" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(tmp);
      try {
        File.WriteAllText(Path.Combine(tmp, "ours.md"), Norm(ours) + "\n", new UTF8Encoding(false)); File.WriteAllText(Path.Combine(tmp, "base.md"), Norm(bv) + "\n", new UTF8Encoding(false)); File.WriteAllText(Path.Combine(tmp, "theirs.md"), Norm(theirs) + "\n", new UTF8Encoding(false));
        string merged = Git(mixes, "merge-file -p \"" + Path.Combine(tmp, "ours.md") + "\" \"" + Path.Combine(tmp, "base.md") + "\" \"" + Path.Combine(tmp, "theirs.md") + "\"", out c);
        if (c == 0) { File.WriteAllText(lp, merged + "\n", new UTF8Encoding(false)); return "OK contexte fusionné avec celui des autres"; }
        File.WriteAllText(Path.Combine(mixes, mix, "CONTEXT.theirs.md"), theirs + "\n", new UTF8Encoding(false));
        return "CONFLIT : ton CONTEXT.md et celui des autres ont changé aux mêmes endroits. Le tien est conservé ; leur version est enregistrée dans CONTEXT.theirs.md : fusionne-les à la main.";
      } finally { try { Directory.Delete(tmp, true); } catch { } }
    }
  }
  // ---------- Fichiers audio d'un mix : envoi (local), contrôle des outils d'analyse, lancement et suivi de l'analyse ----------
  static System.Diagnostics.Process _an = null; static string _anMix = "";
  static readonly object AnLock = new object();
  static string MixAudioRel(string md) {
    string mj = Path.Combine(md, "mix.json"); if (!File.Exists(mj)) return null;
    var m = Regex.Match(File.ReadAllText(mj, Encoding.UTF8), "\"audio\"\\s*:\\s*\"([^\"]+)\""); return m.Success ? m.Groups[1].Value : null;
  }
  static string UploadFile(HttpListenerContext c, string root, string mix, string kind, string name, bool reset) {
    if (!Regex.IsMatch(mix ?? "", @"^[A-Za-z0-9_-]{1,40}$")) return "KO mix invalide";
    if (kind != "audio" && kind != "track" && kind != "descriptif") return "KO type de fichier invalide";
    name = Path.GetFileName(name ?? ""); string ext = Path.GetExtension(name).ToLower();
    if (kind != "descriptif" && Array.IndexOf(new string[] { ".mp3", ".wav", ".flac", ".m4a", ".ogg", ".aif", ".aiff" }, ext) < 0) return "KO format audio non pris en charge";
    if (!Regex.IsMatch(name, @"^[\p{L}\p{N} ._()\[\]+&'\-]{1,120}$")) return "KO nom de fichier non pris en charge (lettres, chiffres, espaces et . _ - ( ) )";
    string md = Path.GetFullPath(Path.Combine(root, "mixes", mix)); if (!md.StartsWith(root) || !Directory.Exists(md)) return "KO mix introuvable";
    string target;
    if (kind == "audio") { string rel = MixAudioRel(md); if (rel == null || rel.Contains("..")) return "KO mix.json sans fichier audio déclaré"; target = Path.GetFullPath(Path.Combine(md, rel.Replace("/", "\\"))); }
    else if (kind == "descriptif") {   // texte du descriptif : remplace descriptif-<mix>.txt (l'ancien est sauvegardé dans clean/backups)
      string mj2 = Path.Combine(md, "mix.json"); var dm = File.Exists(mj2) ? Regex.Match(File.ReadAllText(mj2, Encoding.UTF8), "\"descriptif\"\\s*:\\s*\"([^\"]+)\"") : null;
      string dn = (dm != null && dm.Success) ? dm.Groups[1].Value : null; if (dn == null || !Regex.IsMatch(dn, @"^descriptif-[A-Za-z0-9_-]+\.txt$")) return "KO nom du descriptif absent de mix.json";
      target = Path.GetFullPath(Path.Combine(md, dn));
      if (File.Exists(target)) { string bk = Path.Combine(md, "clean", "backups", "descr" + DateTime.Now.ToString("yyyyMMddHHmmss")); Directory.CreateDirectory(bk); File.Copy(target, Path.Combine(bk, dn), true); }
    }
    else target = Path.GetFullPath(Path.Combine(md, "tracks", name));
    if (!target.StartsWith(md)) return "KO chemin refusé";
    string vDn = null, vTitre = null; double vDur = 0;   // premier audio d'un mix tout juste créé (aucun audio, descriptif encore vierge) : il donne au mix sa durée et son format
    if (kind == "audio" && !File.Exists(target)) {
      string mj3 = Path.Combine(md, "mix.json"), t3 = File.Exists(mj3) ? File.ReadAllText(mj3, Encoding.UTF8) : ""; var d3 = Regex.Match(t3, "\"descriptif\"\\s*:\\s*\"(descriptif-[A-Za-z0-9_-]+\\.txt)\""); string f3 = d3.Success ? Path.Combine(md, d3.Groups[1].Value) : "";
      var v3 = f3.Length > 0 && File.Exists(f3) ? Regex.Match(File.ReadAllText(f3, Encoding.UTF8), @"^\s*(.+) – DESCRIPTIF\s+=+\s+\[00:00 => \d\d:\d\d\] Début\s*$") : null;
      if (v3 != null && v3.Success) {
        if (!double.TryParse(c.Request.QueryString["dur"] ?? "", System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out vDur) || vDur < 2) return "KO durée du fichier audio illisible"; if (vDur >= 6000) return "KO mix trop long : 99 min 59 s au plus (les phases sont notées mm:ss)";
        vDn = d3.Groups[1].Value; vTitre = v3.Groups[1].Value.Trim();
        if (Path.GetExtension(target).ToLower() != ext) { target = Path.Combine(md, "audio" + ext); }
      }
    }
    if (kind == "track" && reset) { string td = Path.GetDirectoryName(target); if (Directory.Exists(td) && Directory.GetFiles(td).Length > 0) { string od = Path.Combine(md, "pistes-remplacees"); Directory.CreateDirectory(od); try { Directory.Move(td, Path.Combine(od, DateTime.Now.ToString("yyyyMMdd-HHmmss"))); } catch (Exception exm) { return "KO anciennes pistes impossibles à mettre de côté : " + exm.Message; } } }   // nouveau lot de pistes : l'ancien n'est jamais effacé, il est mis de côté (« Fichiers inutiles » le propose)
    Directory.CreateDirectory(Path.GetDirectoryName(target)); string part = target + ".part"; long total = 0, limit = kind == "descriptif" ? 2L * 1024 * 1024 : 6L * 1024 * 1024 * 1024;
    try {
      using (var fs = new FileStream(part, FileMode.Create, FileAccess.Write)) { byte[] buf = new byte[262144]; int n; var s = c.Request.InputStream; while ((n = s.Read(buf, 0, buf.Length)) > 0) { total += n; if (total > limit) throw new Exception("fichier trop volumineux (6 Go max)"); fs.Write(buf, 0, n); } }
      if (total == 0) { File.Delete(part); return "KO fichier vide"; }
      if (File.Exists(target)) File.Delete(target); File.Move(part, target);
      if (vDn != null) { string mj4 = Path.Combine(md, "mix.json"); File.WriteAllText(mj4, new Regex("(\"audio\"\\s*:\\s*\")[^\"]*(\")").Replace(File.ReadAllText(mj4, Encoding.UTF8), "${1}" + Path.GetFileName(target) + "${2}", 1), new UTF8Encoding(false)); MixVide(md, vDn, vTitre, vDur); }
    } catch (Exception ex) { try { File.Delete(part); } catch { } return "KO envoi interrompu : " + ex.Message; }
    return "OK " + (kind == "audio" ? "audio" : kind == "descriptif" ? "descriptif" : "piste") + " enregistré(e) (" + (kind == "descriptif" ? (total / 1024) + " Ko" : (total / 1048576) + " Mo") + ")";
  }
  static string RunPs(string root, string script, string args, int timeoutMs) {
    var psi = new System.Diagnostics.ProcessStartInfo("powershell.exe", "-NoProfile -ExecutionPolicy Bypass -File \"" + Path.Combine(root, "tools", script) + "\" " + args);
    psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardOutput = true; psi.StandardOutputEncoding = Encoding.UTF8; psi.WorkingDirectory = root;
    using (var p = System.Diagnostics.Process.Start(psi)) { string o = p.StandardOutput.ReadToEnd(); p.WaitForExit(timeoutMs); return o.Trim(); }
  }
  static string AnalysisCheck(string root, bool needStems) { lock (AnLock) { return RunPs(root, "check-analysis.ps1", needStems ? "-NeedStems" : "", 60000); } }
  static string AnalysisStart(string root, string mix, bool tracks) {
    if (!Regex.IsMatch(mix ?? "", @"^[A-Za-z0-9_-]{1,40}$")) return "KO mix invalide";
    lock (AnLock) {
      if (_an != null && !_an.HasExited) return "KO une analyse est déjà en cours";
      string md = Path.GetFullPath(Path.Combine(root, "mixes", mix)); if (!md.StartsWith(root) || !Directory.Exists(md)) return "KO mix introuvable";
      if (tracks && !(Directory.Exists(Path.Combine(md, "tracks")) && Directory.GetFiles(Path.Combine(md, "tracks")).Length > 0)) return "KO aucune piste envoyée";
      string log = Path.Combine(md, "analysis.log"); File.WriteAllText(log, "", new UTF8Encoding(false));
      var psi = new System.Diagnostics.ProcessStartInfo("powershell.exe", "-NoProfile -ExecutionPolicy Bypass -File \"" + Path.Combine(root, "tools", "run-analysis.ps1") + "\" -MixDir \"" + md + "\"" + (tracks ? " -Tracks" : ""));
      psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardInput = true;   // entrée fermée : héritée du serveur, elle bloquait BirdNET sans fin
      psi.RedirectStandardOutput = true; psi.RedirectStandardError = true; psi.StandardOutputEncoding = Encoding.UTF8; psi.StandardErrorEncoding = Encoding.UTF8; psi.WorkingDirectory = root;
      var p = new System.Diagnostics.Process(); p.StartInfo = psi; object ll = new object();
      System.Diagnostics.DataReceivedEventHandler h = (s, ev) => { if (ev.Data != null) lock (ll) { try { File.AppendAllText(log, ev.Data + "\n", new UTF8Encoding(false)); } catch { } } };
      p.OutputDataReceived += h; p.ErrorDataReceived += h; p.Start(); p.StandardInput.Close(); p.BeginOutputReadLine(); p.BeginErrorReadLine(); _an = p; _anMix = mix;
      return "OK analyse lancée";
    }
  }
  static string AnalysisStatus(string root, string mix) {
    if (!Regex.IsMatch(mix ?? "", @"^[A-Za-z0-9_-]{1,40}$")) return "{\"error\":\"mix invalide\"}";
    lock (AnLock) {
      string log = Path.Combine(root, "mixes", mix, "analysis.log"); string[] lines = File.Exists(log) ? File.ReadAllLines(log, Encoding.UTF8) : new string[0];
      int from = Math.Max(0, lines.Length - 40); var sb = new StringBuilder(); for (int i = from; i < lines.Length; i++) sb.AppendLine(lines[i]);
      bool running = _an != null && !_an.HasExited && _anMix == mix; int code = (_an != null && _an.HasExited && _anMix == mix) ? _an.ExitCode : -1;
      return "{\"running\":" + (running ? "true" : "false") + ",\"exit\":" + code + ",\"log\":" + Json(sb.ToString()) + "}";
    }
  }
  // ---- Outils nécessaires : état (ffmpeg, Git, outils d'analyse du son) et installation à la demande (winget / script), lancée seulement par le bouton « Installer » de la page ----
  static string FindPyForAnalysis(string root) {
    string py = Path.Combine(RepoRoot(root), "audio-analysis", "venv", "Scripts", "python.exe"); if (File.Exists(py)) return py;
    string pa = Environment.GetEnvironmentVariable("PATH") ?? "";
    foreach (string d in pa.Split(';')) { try { if (d.Trim().Length == 0 || d.IndexOf("WindowsApps", StringComparison.OrdinalIgnoreCase) >= 0) continue; string f = Path.Combine(d.Trim(), "python.exe"); if (File.Exists(f)) return f; } catch (Exception) { } }
    return null;
  }
  static bool AnalysisToolsOk(string root) {   // contrôle rapide (présence des dossiers des modules, sans les importer) ; le vrai contrôle reste celui de la fenêtre d'analyse
    string py = FindPyForAnalysis(root); if (py == null) return false;
    string dir = Path.GetDirectoryName(py), sp = Path.GetFullPath(Path.Combine(dir, "..", "Lib", "site-packages")); if (!Directory.Exists(sp)) sp = Path.Combine(dir, "Lib", "site-packages"); if (!Directory.Exists(sp)) return false;
    foreach (string m in new string[] { "numpy", "scipy", "librosa", "soundfile", "torch", "demucs", "beat_this", "mdxnet_infer" }) { if (!Directory.Exists(Path.Combine(sp, m)) && !File.Exists(Path.Combine(sp, m + ".py"))) return false; }
    return true;
  }
  static bool GitOk(string root) { try { int c; Git(RepoRoot(root), "--version", out c); return c == 0; } catch (Exception) { return false; } }
  static bool SonsOk(string root, string t) {   // outils de reconnaissance des sons (cases de Select Audio files) : contrôle rapide par la présence des dossiers et des modèles
    string aa = Path.Combine(RepoRoot(root), "audio-analysis"), sp = Path.Combine(aa, "venv-reco", "Lib", "site-packages"); if (!Directory.Exists(sp)) return false;
    if (t == "animaux") return File.Exists(Path.Combine(aa, "venv-reco", "Scripts", "birdnet-analyze.exe"));
    if (t == "bruits") return Directory.Exists(Path.Combine(sp, "timm")) && File.Exists(Path.Combine(aa, "PretrainedSED", "resources", "BEATs_strong_1.pt"));
    if (t == "ambiance") return Directory.Exists(Path.Combine(sp, "transformers")) && Directory.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".cache", "huggingface", "hub", "models--laion--larger_clap_general", "snapshots"));
    return t == "titres" && Directory.Exists(Path.Combine(sp, "shazamio"));
  }
  static string ToolsStatus(string root) { string so = ""; foreach (string t in new string[] { "animaux", "bruits", "ambiance", "titres" }) so += ",\"" + t + "\":" + (SonsOk(root, t) ? "true" : "false"); return "{\"ffmpeg\":" + (FindFfmpeg() != null ? "true" : "false") + ",\"git\":" + (GitOk(root) ? "true" : "false") + ",\"analysis\":" + (AnalysisToolsOk(root) ? "true" : "false") + ",\"ytdlp\":" + (FindExe("yt-dlp.exe", "yt-dlp.yt-dlp_*") != null ? "true" : "false") + so + "}"; }
  static System.Diagnostics.Process _ti; static StringBuilder _tiLog = new StringBuilder(); static object _tiLock = new object(); static string _tiName = "";
  static string ToolInstall(string root, string tool) {
    lock (_tiLock) {
      if (_ti != null && !_ti.HasExited) return "KO une installation est déjà en cours (" + _tiName + ")";
      string args;
      if (tool == "ffmpeg") args = "-NoProfile -Command \"winget install --id Gyan.FFmpeg -e --silent --accept-package-agreements --accept-source-agreements\"";
      else if (tool == "ytdlp") args = "-NoProfile -Command \"winget install --id yt-dlp.yt-dlp -e --silent --accept-package-agreements --accept-source-agreements\"";
      else if (tool == "git") args = "-NoProfile -Command \"winget install --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements\"";
      else if (tool == "analysis") args = "-NoProfile -ExecutionPolicy Bypass -File \"" + Path.Combine(root, "tools", "install-analysis.ps1") + "\"";
      else if (Regex.IsMatch(tool ?? "", @"^(animaux|bruits|ambiance|titres)(,(animaux|bruits|ambiance|titres)){0,3}$")) args = "-NoProfile -ExecutionPolicy Bypass -File \"" + Path.Combine(root, "tools", "install-sons.ps1") + "\" -Outils " + tool;
      else return "KO outil inconnu";
      _tiLog.Clear();
      var psi = new System.Diagnostics.ProcessStartInfo("powershell.exe", args); psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardInput = true; psi.RedirectStandardOutput = true; psi.RedirectStandardError = true; psi.StandardOutputEncoding = Encoding.UTF8; psi.StandardErrorEncoding = Encoding.UTF8; psi.WorkingDirectory = root;
      var p = new System.Diagnostics.Process(); p.StartInfo = psi;
      System.Diagnostics.DataReceivedEventHandler h = (s0, ev) => { if (ev.Data != null) lock (_tiLock) { _tiLog.AppendLine(ev.Data); if (_tiLog.Length > 20000) _tiLog.Remove(0, _tiLog.Length - 12000); } };
      p.OutputDataReceived += h; p.ErrorDataReceived += h; p.Start(); p.StandardInput.Close(); p.BeginOutputReadLine(); p.BeginErrorReadLine(); _ti = p; _tiName = tool;
      return "OK installation lancée";
    }
  }
  static string ToolInstallStatus() {
    lock (_tiLock) {
      bool running = _ti != null && !_ti.HasExited; int code = (_ti != null && _ti.HasExited) ? _ti.ExitCode : -1; string log = _tiLog.ToString(); if (log.Length > 3000) log = log.Substring(log.Length - 3000);
      return "{\"running\":" + (running ? "true" : "false") + ",\"exit\":" + code + ",\"tool\":" + Json(_tiName) + ",\"log\":" + Json(log) + "}";
    }
  }
  // ---------- Titres et artistes (« Artistes et morceaux ») : tools/titres.py, une recherche à la fois, lancée et arrêtée par la page ----------
  static System.Diagnostics.Process _tr; static string _trMix = ""; static bool _trStop; static readonly StringBuilder _trLog = new StringBuilder(); static readonly object TrLock = new object();
  static string Titres(string root, string act, string mix) {
    if (!Regex.IsMatch(mix ?? "", @"^[A-Za-z0-9_-]{1,40}$")) return "KO mix invalide"; string md = Path.Combine(root, "mixes", mix); if (!File.Exists(Path.Combine(md, "mix.json"))) return "KO mix introuvable";
    lock (TrLock) {
      bool running = _tr != null && !_tr.HasExited;
      if (act == "stop") { if (running && _trMix == mix) { _trStop = true; try { _tr.Kill(); } catch (Exception) { } } return "OK"; }
      if (act == "start") {
        if (running) return "KO une recherche est déjà en cours (" + _trMix + ")"; if (!SonsOk(root, "titres")) return "KO shazamio n'est pas installé"; string ff = FindFfmpeg(); if (ff == null) return "KO ffmpeg n'est pas installé";
        var psi = new System.Diagnostics.ProcessStartInfo(Path.Combine(RepoRoot(root), "audio-analysis", "venv-reco", "Scripts", "python.exe"), "-X utf8 \"" + Path.Combine(root, "tools", "titres.py") + "\" \"" + md + "\"");
        psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardInput = true; psi.RedirectStandardOutput = true; psi.RedirectStandardError = true; psi.StandardOutputEncoding = Encoding.UTF8; psi.StandardErrorEncoding = Encoding.UTF8; psi.WorkingDirectory = root; psi.EnvironmentVariables["PATH"] = Path.GetDirectoryName(ff) + ";" + psi.EnvironmentVariables["PATH"];
        var p = new System.Diagnostics.Process(); p.StartInfo = psi; lock (_trLog) { _trLog.Clear(); }
        System.Diagnostics.DataReceivedEventHandler h = (s0, ev) => { if (ev.Data != null) lock (_trLog) { _trLog.AppendLine(ev.Data); } };
        p.OutputDataReceived += h; p.ErrorDataReceived += h; p.Start(); p.StandardInput.Close(); p.BeginOutputReadLine(); p.BeginErrorReadLine(); _tr = p; _trMix = mix; _trStop = false; return "OK recherche lancée";
      }
      if (_trMix != mix) return "{\"running\":false,\"exit\":-1,\"stop\":false,\"log\":\"\"}";
      int code = _tr != null && !running ? _tr.ExitCode : -1; string lg; lock (_trLog) { lg = _trLog.ToString(); } if (lg.Length > 20000) lg = lg.Substring(lg.Length - 20000);
      return "{\"running\":" + (running ? "true" : "false") + ",\"exit\":" + code + ",\"stop\":" + (_trStop ? "true" : "false") + ",\"log\":" + Json(lg) + "}";
    }
  }
  // ---------- Nouveau mix (titre seul) : dossier mixes/<slug>/ avec mix.json, descriptif, fxmap.js et une analyse vide ; durée provisoire d'une minute, remplacée par celle du premier audio choisi (UploadFile) ----------
  static void MixVide(string md, string dn, string titre, double dur) {   // descriptif d'une seule phase et analyse vide (silence) : la page fonctionne tout de suite ; l'analyse du son les remplace
    var u8 = new UTF8Encoding(false); int secs = (int)Math.Ceiling(dur), frames = secs * 10; string low = string.Join(",", System.Linq.Enumerable.Repeat("-120", frames)), zero = string.Join(",", System.Linq.Enumerable.Repeat("0", frames));
    File.WriteAllText(Path.Combine(md, dn), titre + " – DESCRIPTIF\n\n======================================================================\n\n[00:00 => " + (secs / 60).ToString("00") + ":" + (secs % 60).ToString("00") + "] Début\n", u8);
    File.WriteAllText(Path.Combine(md, "features.js"), "window.FEATURES={hop:0.1,frames:" + frames + ",rms:[" + low + "],sub:[" + zero + "],bass:[" + zero + "],lowmid:[" + zero + "],mid:[" + zero + "],high:[" + zero + "],flux:[" + zero + "]};", u8);
  }
  static string MixNew(string body, string root) {
    string title = (body ?? "").Replace("\r", "").Split('\n')[0].Trim();
    if (!Regex.IsMatch(title, @"^[\p{L}\p{N} _\-'&+()]{1,40}$")) return "KO nom du mix : 1 à 40 caractères (lettres, chiffres, espaces, - _ ' & + ( ))";
    var sb = new StringBuilder(); foreach (char ch in title.Normalize(NormalizationForm.FormD).ToLowerInvariant()) { if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch == '_') sb.Append(ch); else if ((ch == ' ' || ch == '-') && sb.Length > 0 && sb[sb.Length - 1] != '-') sb.Append('-'); }
    string slug = sb.ToString().Trim('-'); if (slug.Length == 0) return "KO nom du mix sans lettre ni chiffre";
    lock (Lock) {
      string mixes = Path.GetFullPath(Path.Combine(root, "mixes")), md = Path.Combine(mixes, slug);
      if (Directory.Exists(md) || File.Exists(md)) return "KO un mix « " + slug + " » existe déjà";
      Directory.CreateDirectory(md); var u8 = new UTF8Encoding(false); string dn = "descriptif-" + slug + ".txt", up = title.ToUpperInvariant();
      File.WriteAllText(Path.Combine(md, "mix.json"), "{\n    \"slug\":  " + Json(slug) + ",\n    \"title\":  " + Json(up) + ",\n    \"audio\":  " + Json("audio.wav") + ",\n    \"descriptif\":  " + Json(dn) + "\n}", u8);
      MixVide(md, dn, up, 60);
      File.WriteAllText(Path.Combine(md, "fxmap.js"), "window.FXMAP={phases:{},events:{}};", u8);
      File.WriteAllText(Path.Combine(md, "CONTEXT.md"), "# " + up + " : contexte du mix\n\nIntention artistique, palette, règles de l'auteur, décisions durables.\n", u8);
      return "OK " + slug;
    }
  }
  // ---------- Onglet DL YOUTUBE : contrôle de la qualité disponible puis téléchargement audio (un seul travail à la fois) ----------
  static System.Diagnostics.Process _yt; static readonly object YtLock = new object();
  static List<string> _ytItems = new List<string>(), _ytFiles = new List<string>(), _ytMsg = new List<string>(); static string _ytProg = "", _ytMode = "", _ytDir = ""; static bool _ytCancelled = false;
  static string FindExe(string exe, string pkgFilter) {
    foreach (string d in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';')) { try { if (d.Trim().Length == 0) continue; string f = Path.Combine(d.Trim(), exe); if (File.Exists(f)) return f; } catch (Exception) { } }
    try { string pk = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? "", "Microsoft\\WinGet\\Packages"); foreach (string d in Directory.GetDirectories(pk, pkgFilter)) { string[] fs = Directory.GetFiles(d, exe, SearchOption.AllDirectories); if (fs.Length > 0) return fs[0]; } } catch (Exception) { }
    return null;
  }
  static string YtDefaultName(string s) { var sb = new StringBuilder(); foreach (char ch in s ?? "") { if (Array.IndexOf(Path.GetInvalidFileNameChars(), ch) < 0) sb.Append(ch); else sb.Append(' '); } string r = Regex.Replace(sb.ToString(), @"\s+", " ").Trim().TrimEnd('.'); if (r.Length > 80) r = r.Substring(0, 80).Trim(); return r; }
  static string Yt(HttpListenerContext c, string root) {
    string act = c.Request.QueryString["do"] ?? "status", body = ""; using (var sr = new StreamReader(c.Request.InputStream, Encoding.UTF8)) body = sr.ReadToEnd();
    string desk = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
    if (act == "status") return YtStatus(desk);
    lock (YtLock) {
      bool running = _yt != null && !_yt.HasExited;
      if (act == "cancel") { if (running) { _ytCancelled = true; try { var k = new System.Diagnostics.ProcessStartInfo("taskkill.exe", "/T /F /PID " + _yt.Id); k.UseShellExecute = false; k.CreateNoWindow = true; System.Diagnostics.Process.Start(k).WaitForExit(10000); } catch (Exception) { } } return "OK"; }
      if (act == "open") { if (_ytDir.Length > 0 && Directory.Exists(_ytDir)) { System.Diagnostics.Process.Start("explorer.exe", "\"" + _ytDir + "\""); return "OK"; } return "KO dossier introuvable"; }
      if (act != "check" && act != "download" && act != "update") return "KO action inconnue";
      if (running) return "KO un travail yt-dlp est déjà en cours";
      string exe = FindExe("yt-dlp.exe", "yt-dlp.yt-dlp_*"); if (exe == null) return "KO yt-dlp n'est pas installé";
      string[] a = body.Replace("\r", "").Split('\n'); string args;
      if (act == "update") {
        exe = "powershell.exe"; args = "-NoProfile -Command \"winget upgrade --id yt-dlp.yt-dlp -e --silent --accept-package-agreements --accept-source-agreements\"";
      } else {
        string url = a[0].Trim(); if (url.Length > 2000 || !Regex.IsMatch(url, "^https?://[^\\s\"<>|^]+$")) return "KO adresse invalide (elle doit commencer par https://)";
        bool list = a.Length > 1 && a[1] == "1";
        args = "--ignore-config --encoding utf-8 --newline --ignore-errors " + (list ? "--yes-playlist " : "--no-playlist ");
        string ff = FindExe("ffmpeg.exe", "yt-dlp.FFmpeg_*") ?? FindFfmpeg();
        if (act == "check") {
          args += "--simulate -f ba/b --print \"ITEM\t%(playlist_index|1)s\t%(n_entries|1)s\t%(title)s\t%(playlist_title|)s\t%(acodec)s\t%(abr,tbr|0)s\t%(asr|0)s\t%(ext)s\t%(filesize,filesize_approx|0)s\t%(duration|0)s\t%(format_id)s\"";
        } else {
          if (a.Length < 5) return "KO requête incomplète";
          string fmt = a[2], name = YtDefaultName(a[3]), parent = a[4].Trim().Length > 0 ? a[4].Trim() : desk;
          if (name.Length == 0) return "KO donne un nom au dossier";
          if (parent.IndexOf('"') >= 0 || !Path.IsPathRooted(parent) || !Directory.Exists(parent)) return "KO dossier de destination introuvable";
          if (ff == null) return "KO ffmpeg est nécessaire pour extraire l'audio";
          string dir = Path.Combine(parent.TrimEnd('\\'), name); Directory.CreateDirectory(dir);
          string conv = fmt == "wav" ? "--audio-format wav" : fmt == "flac" ? "--audio-format flac" : fmt == "mp3" ? "--audio-format mp3 --audio-quality 320K" : "--audio-format best";
          args += "-f ba/b -x " + conv + " --embed-metadata --windows-filenames --ffmpeg-location \"" + ff + "\" -P \"" + dir + "\" -o \"%(playlist_index&{} - |)s%(title).150B.%(ext)s\" --no-simulate --progress --progress-template \"download:PROG\t%(progress._percent_str)s\t%(info.playlist_index|1)s\t%(info.n_entries|1)s\t%(info.title)s\" --print \"after_move:DONE\t%(filepath)s\"";
          _ytDir = dir;
        }
        args += " -- \"" + url + "\"";
      }
      _ytItems.Clear(); _ytFiles.Clear(); _ytMsg.Clear(); _ytProg = ""; _ytMode = act; _ytCancelled = false;
      var psi = new System.Diagnostics.ProcessStartInfo(exe, args); psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardOutput = true; psi.RedirectStandardError = true; psi.StandardOutputEncoding = Encoding.UTF8; psi.StandardErrorEncoding = Encoding.UTF8; psi.WorkingDirectory = root;
      psi.EnvironmentVariables["PYTHONIOENCODING"] = "utf-8";
      var p = new System.Diagnostics.Process(); p.StartInfo = psi;
      System.Diagnostics.DataReceivedEventHandler h = (s0, ev) => { string ln = ev.Data; if (ln == null) return; lock (_ytMsg) {
        if (ln.StartsWith("ITEM\t")) _ytItems.Add(ln.Substring(5)); else if (ln.StartsWith("DONE\t")) _ytFiles.Add(Path.GetFileName(ln.Substring(5))); else if (ln.StartsWith("PROG\t")) _ytProg = ln.Substring(5);
        else if (ln.Trim().Length > 0 && (act == "update" || ln.StartsWith("ERROR") || ln.StartsWith("WARNING"))) { _ytMsg.Add(ln); if (_ytMsg.Count > 30) _ytMsg.RemoveAt(0); } } };
      p.OutputDataReceived += h; p.ErrorDataReceived += h; p.Start(); p.BeginOutputReadLine(); p.BeginErrorReadLine(); _yt = p;
      return "OK";
    }
  }
  static string JsonList(List<string> l) { var sb = new StringBuilder("["); for (int i = 0; i < l.Count; i++) { if (i > 0) sb.Append(','); sb.Append(JsonTab(l[i])); } return sb.Append(']').ToString(); }
  static string JsonTab(string s) { return Json((s ?? "").Replace("\t", "\uE000")).Replace("\uE000", "\\t"); }   // garde les tabulations, qui séparent les champs (un caractère de contrôle serait effacé par Json : titres et qualités illisibles)
  static string YtStatus(string desk) {
    var p = _yt; bool running = p != null && !p.HasExited; if (p != null && !running) p.WaitForExit();   // vide les derniers messages
    int code = (p != null && !running) ? p.ExitCode : -1;
    lock (_ytMsg) {
      return "{\"installed\":" + (FindExe("yt-dlp.exe", "yt-dlp.yt-dlp_*") != null ? "true" : "false") + ",\"deno\":" + (FindExe("deno.exe", "DenoLand.Deno_*") != null ? "true" : "false") + ",\"desktop\":" + Json(desk) + ",\"mode\":" + Json(_ytMode) + ",\"running\":" + (running ? "true" : "false") + ",\"cancelled\":" + (_ytCancelled ? "true" : "false") + ",\"exit\":" + code + ",\"dir\":" + Json(_ytDir) + ",\"prog\":" + JsonTab(_ytProg) + ",\"items\":" + JsonList(_ytItems) + ",\"files\":" + JsonList(_ytFiles) + ",\"messages\":" + JsonList(_ytMsg) + "}";
    }
  }
  // ---------- IA « sur demande » : bouton « Connecter l'IA » du prompteur. Le serveur lance Claude Code sans fenêtre pour chaque prompt envoyé après la connexion.
  // Droits (choix de l'auteur) : lire et modifier les fichiers du projet, rien d'autre. Aucune commande : build.ps1 est lancé par le serveur après coup ; les scripts (.ps1, .bat) ne sont pas modifiables.
  static readonly object AiLock = new object(); static bool _aiOn = false; static System.Diagnostics.Process _aiProc; static string _aiSession = "", _aiError = "", _aiText = ""; static long _aiSince = 0, _aiCurrent = 0; static Thread _aiThread;
  static List<string> _aiLines = new List<string>(); static HashSet<long> _aiSeen = new HashSet<long>();
  static string FindClaude() { string h = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".local\\bin\\claude.exe"); return File.Exists(h) ? h : FindExe("claude.exe", "Anthropic.ClaudeCode_*"); }
  static bool ExternalAi(string root) { try { string hb = Path.Combine(root, ".ai-alive"); return File.Exists(hb) && (DateTime.UtcNow - File.GetLastWriteTimeUtc(hb)).TotalSeconds < 90; } catch (Exception) { return false; } }
  static void KillAi() { var p = _aiProc; if (p != null) { try { if (!p.HasExited) { var k = new System.Diagnostics.ProcessStartInfo("taskkill.exe", "/T /F /PID " + p.Id); k.UseShellExecute = false; k.CreateNoWindow = true; System.Diagnostics.Process.Start(k).WaitForExit(10000); } } catch (Exception) { } } }
  static string Ai(string act, string root) {
    if (act == "status") return AiStatus(root);
    lock (AiLock) {
      if (act == "stop") { _aiStop = true; KillAi(); return "OK"; }
      if (act == "disconnect") { _aiOn = false; _aiStop = true; _aiSession = ""; KillAi(); return "OK"; }
      if (act != "connect") return "KO action inconnue";
      if (_aiOn) return "OK";
      if (FindClaude() == null) return "KO Claude Code n'est pas installé sur cet ordinateur";
      if (ExternalAi(root)) return "KO une IA est déjà connectée (veilleur de prompts en cours)";
      var psi = new System.Diagnostics.ProcessStartInfo(FindClaude(), "auth status"); psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardOutput = true; psi.RedirectStandardError = true; CleanEnv(psi);
      string st; using (var p = System.Diagnostics.Process.Start(psi)) { st = p.StandardOutput.ReadToEnd(); p.WaitForExit(30000); }
      if (!Regex.IsMatch(st, "\"loggedIn\"\\s*:\\s*true")) return "KO LOGIN";
      _aiOn = true; _aiError = ""; _aiText = ""; _aiSession = ""; _aiCurrent = 0; _aiLines.Clear(); _aiSince = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds - 2000;
      if (_aiThread == null) { _aiThread = new Thread(() => { while (true) { Thread.Sleep(1500); try { if (_aiOn) AiWork(root); } catch (Exception ex) { _aiError = ex.Message; } } }); _aiThread.IsBackground = true; _aiThread.Start(); }
      return "OK";
    }
  }
  static void CleanEnv(System.Diagnostics.ProcessStartInfo psi) { var drop = new List<string>(); foreach (string k in psi.EnvironmentVariables.Keys) if (k.StartsWith("claude", StringComparison.OrdinalIgnoreCase)) drop.Add(k); foreach (var k in drop) psi.EnvironmentVariables.Remove(k); }
  static string JsonString(string json, string key) {   // valeur texte d'une clé dans une ligne JSON (suffisant pour les lignes de Claude Code et les prompts)
    var m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\""); if (!m.Success) return "";
    return Regex.Replace(m.Groups[1].Value, @"\\(u[0-9a-fA-F]{4}|.)", x => { string v = x.Groups[1].Value; if (v.Length == 5) return ((char)Convert.ToInt32(v.Substring(1), 16)).ToString(); return v == "n" ? "\n" : v == "t" ? " " : v == "r" ? "" : v; });
  }
  // ---------- Prompts artistiques de la page : [CREATE] (« Créer l'anim de la phase »), [CLEAN] et [CLEAN-APPLY] (« Clean anim/transitions de phase »).
  // L'IA lancée ici n'a aucune commande : le serveur lui joint les règles, la fiche de la phase, les planches d'images et les mesures ; après chaque écriture il reconstruit la page,
  // la redessine dans un navigateur invisible (tools/controle.js) et lui remontre le résultat, jusqu'à ce qu'elle le juge conforme.
  static int _port = 8765; static string _ctlId = "", _ctlDir = "", _ctlPre = "", _ctlErr = ""; static readonly object CtlLock = new object(); static ManualResetEvent _ctlEnd = new ManualResetEvent(false); static volatile bool _aiStop = false;
  static string DocSection(string root, string title) {
    try { string doc = File.ReadAllText(Path.Combine(root, "docs", "moteur-effets.md"), Encoding.UTF8).Replace("\r", ""); int a = doc.IndexOf("## " + title), b = a < 0 ? -1 : doc.IndexOf("\n## ", a + 5); return a < 0 ? "" : b > 0 ? doc.Substring(a, b - a) : doc.Substring(a); } catch (Exception) { return ""; }
  }
  static void AiNote(string s) { lock (_aiLines) { _aiLines.Add("{\"type\":\"assistant\",\"message\":{\"content\":[{\"type\":\"text\",\"text\":" + Json(s) + "}]}}"); } }
  static string FindBrowser() {
    foreach (string p in new string[] { Environment.GetEnvironmentVariable("ProgramFiles(x86)"), Environment.GetEnvironmentVariable("ProgramFiles"), Environment.GetEnvironmentVariable("LOCALAPPDATA") }) { if (string.IsNullOrEmpty(p)) continue; foreach (string q in new string[] { "Microsoft\\Edge\\Application\\msedge.exe", "Google\\Chrome\\Application\\chrome.exe" }) { string f = Path.Combine(p, q); if (File.Exists(f)) return f; } }
    return null;
  }
  static string CtlReceive(HttpListenerContext c) {   // images et mesures envoyées par tools/controle.js ; jeton à usage unique
    string id = c.Request.QueryString["id"] ?? "", name = c.Request.QueryString["name"] ?? "", body; using (var sr = new StreamReader(c.Request.InputStream, Encoding.UTF8)) body = sr.ReadToEnd();
    if (_ctlId.Length == 0 || id != _ctlId) return "KO jeton";
    if (name == "histoire" || name == "gestes" || name == "transitions") File.WriteAllBytes(Path.Combine(_ctlDir, _ctlPre + "-" + name + ".png"), Convert.FromBase64String(body));
    else if (name == "mesures") File.WriteAllText(Path.Combine(_ctlDir, _ctlPre + "-mesures.txt"), body, new UTF8Encoding(false));
    else if (name == "erreur") { _ctlErr = body; _ctlEnd.Set(); }
    else if (name == "fin") _ctlEnd.Set(); else return "KO nom";
    return "OK";
  }
  static string Controle(string root, string mix, string start, string dir, string pre) {   // "" = tout est reçu ; sinon le message d'erreur
    lock (CtlLock) {
      string br = FindBrowser(); if (br == null) return "ni Edge ni Chrome sur ce PC";
      Directory.CreateDirectory(dir); foreach (string n in new string[] { "-histoire.png", "-gestes.png", "-transitions.png", "-mesures.txt" }) { string f = Path.Combine(dir, pre + n); if (File.Exists(f)) File.Delete(f); }
      string prof = Path.Combine(Path.GetTempPath(), "animadome-controle-" + Guid.NewGuid().ToString("N"));
      _ctlErr = ""; _ctlDir = dir; _ctlPre = pre; _ctlEnd.Reset(); _ctlId = Guid.NewGuid().ToString("N");
      System.Diagnostics.Process p = null;
      try {
        var psi = new System.Diagnostics.ProcessStartInfo(br, "--headless=new --disable-gpu --no-first-run --no-default-browser-check --disable-extensions --mute-audio --window-size=1600,1200 --user-data-dir=\"" + prof + "\" \"http://localhost:" + _port + "/show.html?mix=" + mix + "&controle=" + _ctlId + "&phase=" + start + "\"");
        psi.UseShellExecute = false; psi.CreateNoWindow = true; p = System.Diagnostics.Process.Start(psi);
        bool ok = _ctlEnd.WaitOne(120000); return _ctlErr.Length > 0 ? _ctlErr : ok ? "" : "la page n'a pas répondu en 2 minutes";
      } catch (Exception ex) { return ex.Message; }
      finally {
        _ctlId = ""; if (p != null) { try { var k = new System.Diagnostics.ProcessStartInfo("taskkill.exe", "/T /F /PID " + p.Id); k.UseShellExecute = false; k.CreateNoWindow = true; System.Diagnostics.Process.Start(k).WaitForExit(10000); } catch (Exception) { } }
        for (int i = 0; i < 10 && Directory.Exists(prof); i++) { try { Directory.Delete(prof, true); } catch (Exception) { Thread.Sleep(300); } }
      }
    }
  }
  static string CtlText(string dir, string pre, string err) {   // ce que l'IA lit : chemins des images et mesures
    var sb = new StringBuilder(); if (err.Length > 0) sb.Append("ERREUR, la page ne s'affiche pas correctement : " + err + "\n");
    foreach (string n in new string[] { "histoire", "gestes", "transitions" }) { string f = Path.Combine(dir, pre + "-" + n + ".png"); if (File.Exists(f)) sb.Append("- image " + n + " : " + f + "\n"); }
    string m = Path.Combine(dir, pre + "-mesures.txt"); if (File.Exists(m)) sb.Append(Regex.Replace(File.ReadAllText(m, Encoding.UTF8), @"\n?SIG [^\n]*", "") + "\n");
    return sb.ToString();
  }
  static string CtlOthers(string dir, string pre, string num) {   // autres phases dont les images ont changé depuis « avant »
    try {
      var A = new Dictionary<string, string>(); var bad = new List<string>();
      foreach (Match m in Regex.Matches(File.ReadAllText(Path.Combine(dir, "avant-mesures.txt")), @"SIG (\S+) (-?\d+)")) A[m.Groups[1].Value] = m.Groups[2].Value;
      foreach (Match m in Regex.Matches(File.ReadAllText(Path.Combine(dir, pre + "-mesures.txt")), @"SIG (\S+) (-?\d+)")) { string v; if (m.Groups[1].Value != num && A.TryGetValue(m.Groups[1].Value, out v) && v != m.Groups[2].Value) bad.Add(m.Groups[1].Value); }
      return bad.Count == 0 ? "Les autres phases n'ont pas changé.\n" : "ATTENTION, tu as aussi modifié d'autres phases, à remettre comme avant : " + string.Join(", ", bad.ToArray()) + "\n";
    } catch (Exception) { return ""; }
  }
  static readonly string CtlLegend = "Planches (dôme vu de dessus, sommet au centre, instant en secondes au-dessus de chaque image) : histoire = 20 instants du début à la fin ; gestes = 4 moments, une ligne chacun, 8 images toutes les 0,2 s ; transitions = 10 images autour du début de la phase, puis 10 autour de sa fin.\n";
  static string MixBackup(string root, string mixDir, string bk) {
    try {
      Directory.CreateDirectory(bk);
      foreach (string f in Directory.GetFiles(mixDir)) { string n = Path.GetFileName(f); if (n == "fxmap.js" || n == "layers.js" || n == "layers-plan.json" || n == "events-plan.json" || n == "events-timing.json" || n == "curves.json" || n == "graphs.json" || n == "CONTEXT.md" || (n.StartsWith("descriptif-") && n.EndsWith(".txt") && !n.EndsWith(".bak.txt"))) File.Copy(f, Path.Combine(bk, n), true); }
      File.Copy(Path.Combine(root, "show.template.html"), Path.Combine(bk, "show.template.html"), true); return "";
    } catch (Exception ex) { return ex.Message; }
  }
  static void MixRestore(string root, string mixDir, string bk) {   // page cassée par l'IA : l'état d'avant revient, sa version est gardée dans <sauvegarde>/casse
    string k = Path.Combine(bk, "casse"); Directory.CreateDirectory(k);
    foreach (string n in new string[] { "fxmap.js", "layers.js", "show.template.html" }) { string src = Path.Combine(bk, n), dst = Path.Combine(n == "show.template.html" ? root : mixDir, n); if (!File.Exists(src)) continue; if (File.Exists(dst)) File.Copy(dst, Path.Combine(k, n), true); File.Copy(src, dst, true); }
    foreach (string src in Directory.GetFiles(bk, "descriptif-*.txt")) { string dst = Path.Combine(mixDir, Path.GetFileName(src)); File.Copy(dst, Path.Combine(k, Path.GetFileName(src)), true); File.Copy(src, dst, true); }
    string r; RunPsIn(root, "build.ps1", out r, "");
  }
  static string Brief(string root, string mixDir, int st) {
    try {
      string py = FindPyForAnalysis(root); if (py == null || !File.Exists(Path.Combine(mixDir, "analysis2.js"))) return "";
      var psi = new System.Diagnostics.ProcessStartInfo(py, "\"" + Path.Combine(root, "tools", "phase-brief.py") + "\" \"" + mixDir + "\" " + (st / 60) + ":" + (st % 60).ToString("00"));
      psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardOutput = true; psi.StandardOutputEncoding = Encoding.UTF8; psi.EnvironmentVariables["PYTHONIOENCODING"] = "utf-8";
      using (var p = System.Diagnostics.Process.Start(psi)) { var rd = p.StandardOutput.ReadToEndAsync(); if (!p.WaitForExit(60000)) { p.Kill(); return ""; } return p.ExitCode == 0 ? rd.Result.Replace("\r", "") : ""; }
    } catch (Exception) { return ""; }
  }
  static void MarkDone(string mixDir, int st) {   // la page retire le rouge de la description (anim-a-jour.json, voir tools/anim-a-jour.py)
    try {
      string f = Path.Combine(mixDir, "anim-a-jour.json"), o = File.Exists(f) ? File.ReadAllText(f, Encoding.UTF8).Trim() : "{}"; if (!o.EndsWith("}")) o = "{}";
      long ms = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds; o = Regex.Replace(o, ",?\\s*\"" + st + "\"\\s*:\\s*\\d+", ""); o = Regex.Replace(o, "^\\{\\s*,", "{");
      string h = o.Substring(0, o.Length - 1).TrimEnd(); File.WriteAllText(f, h + (h.EndsWith("{") ? "" : ", ") + "\"" + st + "\": " + ms + "}", new UTF8Encoding(false));
    } catch (Exception) { }
  }
  static string FindNode() { string n = FindExe("node.exe", "OpenJS.NodeJS*"); if (n != null) return n; foreach (string v in new string[] { "ProgramFiles", "ProgramFiles(x86)" }) { string p = Environment.GetEnvironmentVariable(v); if (string.IsNullOrEmpty(p)) continue; string f = Path.Combine(p, "nodejs\\node.exe"); if (File.Exists(f)) return f; } return null; }
  // Animations nodales : l'IA du prompteur reçoit les outils du serveur MCP local (tools/mcp-animadome.js, il faut Node.js) ; elle n'écrit jamais graphs.json elle-même.
  static string McpArgs(string root, out string regle) {
    string node = FindNode(), mcp = Path.Combine(root, "tools", "mcp-animadome.js");
    if (node == null || !File.Exists(mcp)) { regle = " Les outils des animations nodales ne sont pas disponibles ici (Node.js absent) : pour une demande qui commence par [GRAPH], dis-le a l'auteur et ne modifie rien."; return ""; }
    string cfg = Path.Combine(Path.GetTempPath(), "animadome-mcp.json"); File.WriteAllText(cfg, "{\"mcpServers\":{\"animadome\":{\"command\":" + Json(node) + ",\"args\":[" + Json(mcp) + "]}}}", new UTF8Encoding(false));
    regle = " Animations nodales (demande qui commence par [GRAPH], ou effet nouveau a creer) : passe uniquement par les outils mcp__animadome__*, en commencant par guide ; verifie avant d'ecrire ; termine en donnant le nom de l'animation et ses parametres. Exception, demande qui parle d'une brique Prompt : son code s'ecrit comme un effet de l'outil (moteur-effets.md), puis son nom s'inscrit dans le noeud (option fx) avec ecrire_animation.";
    return " --mcp-config \"" + cfg + "\" --allowedTools \"mcp__animadome\"";
  }
  static bool RunClaude(string root, string input, string model, out string result, out string error) {   // un échange avec Claude Code, dans la session en cours s'il y en a une
    var args = new StringBuilder("-p --restricted --strict-mcp-config --tools \"Read,Edit,Write,Glob,Grep\" --permission-mode acceptEdits --output-format stream-json --verbose");
    if (model.Length > 0) args.Append(" --model " + model);
    if (_aiSession.Length > 0) args.Append(" --resume " + _aiSession);
    string regleG; args.Append(McpArgs(root, out regleG));
    args.Append(" --append-system-prompt \"Tu es lance par le prompteur d'ANIMADOME. Reponds en francais, en quelques phrases simples. Lis CLAUDE.md et le CONTEXT.md du mix avant d'agir. Tu n'as aucune commande : ne lance rien (ni build.ps1, ni veilleur) et ne modifie pas prompts-done.json, le serveur s'en charge apres ta reponse. Les scripts ne sont pas modifiables. Pour toute animation creee ou retouchee, applique l'ensemble de regles de dome-preview/docs/moteur-effets.md, section Dessiner avec les barres. Si la demande est ambigue ou impossible, dis-le au lieu de deviner. Le fichier graphs.json d'un mix ne s'ecrit jamais a la main." + regleG + "\"");
    args.Append(" --disallowedTools \"Edit(**/*.ps1)\" \"Edit(**/*.bat)\" \"Edit(**/*.cmd)\" \"Edit(**/*.exe)\" \"Edit(**/graphs.json)\"");
    var psi = new System.Diagnostics.ProcessStartInfo(FindClaude(), args.ToString()); psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardInput = true; psi.RedirectStandardOutput = true; psi.RedirectStandardError = true; psi.StandardOutputEncoding = Encoding.UTF8; psi.StandardErrorEncoding = Encoding.UTF8; psi.WorkingDirectory = RepoRoot(root); CleanEnv(psi);
    string res = null; bool failed = false; var err = new StringBuilder();
    try {
      var p = new System.Diagnostics.Process(); p.StartInfo = psi;
      p.OutputDataReceived += (s0, ev) => { if (ev.Data == null) return; if (ev.Data.Contains("\"type\":\"result\"")) { res = JsonString(ev.Data, "result"); failed = Regex.IsMatch(ev.Data, "\"is_error\"\\s*:\\s*true"); var sm = Regex.Match(ev.Data, "\"session_id\"\\s*:\\s*\"([0-9a-fA-F-]{36})\""); if (sm.Success) _aiSession = sm.Groups[1].Value; } else if (ev.Data.Contains("\"type\":\"assistant\"")) lock (_aiLines) { _aiLines.Add(ev.Data.Length > 4000 ? ev.Data.Substring(0, 4000) : ev.Data); if (_aiLines.Count > 60) _aiLines.RemoveAt(0); } };
      p.ErrorDataReceived += (s0, ev) => { if (ev.Data != null && err.Length < 2000) err.AppendLine(ev.Data); };
      p.Start(); _aiProc = p; p.BeginOutputReadLine(); p.BeginErrorReadLine();
      byte[] b = Encoding.UTF8.GetBytes(input); p.StandardInput.BaseStream.Write(b, 0, b.Length); p.StandardInput.Close(); p.WaitForExit();
      result = res ?? ""; error = (res == null || failed || p.ExitCode != 0) ? (!string.IsNullOrEmpty(res) ? res : err.Length > 0 ? err.ToString().Trim() : "Claude Code s'est arrêté (prompt interrompu).") : "";
      return error.Length == 0;
    } finally { _aiProc = null; }
  }
  static void AiWork(string root) {   // traite le plus ancien prompt en attente, tous mix confondus
    string mixes = Path.Combine(root, "mixes"), mixDir = null, line = null; long id = long.MaxValue;
    foreach (string d in Directory.GetDirectories(mixes)) {
      string pj = Path.Combine(d, "prompts.jsonl"), dj0 = Path.Combine(d, "prompts-done.json"); if (!File.Exists(pj)) continue;
      string done0 = File.Exists(dj0) ? File.ReadAllText(dj0, Encoding.UTF8) : "";
      foreach (string l in File.ReadAllLines(pj, Encoding.UTF8)) { var m = Regex.Match(l, "\"id\"\\s*:\\s*(\\d+)"); long v; if (!m.Success || !long.TryParse(m.Groups[1].Value, out v)) continue; if (v < _aiSince || v >= id || _aiSeen.Contains(v) || done0.Contains("\"" + v + "\"")) continue; id = v; line = l; mixDir = d; }
    }
    if (line == null) return;
    string mix = Path.GetFileName(mixDir), kind = JsonString(line, "kind"), num = JsonString(line, "phaseNum"); var sm0 = Regex.Match(line, "\"phaseStart\"\\s*:\\s*(\\d+)"); int st = sm0.Success ? int.Parse(sm0.Groups[1].Value) : -1;
    bool mk = kind == "create" && st >= 0, cl = kind == "clean" && st >= 0, ap = kind == "clean-apply" && st >= 0, art = mk || cl || ap;
    string bkId = kind + "-" + id, bk = Path.Combine(mixDir, "clean", "backups", bkId), result, error;
    _aiStop = false; lock (_aiLines) { _aiLines.Clear(); } _aiError = ""; _aiText = JsonString(line, "text"); _aiCurrent = id; _aiSeen.Add(id);
    try {
      var input = new StringBuilder("Prompt envoye depuis la page (mix " + mix + ", dossier dome-preview/mixes/" + mix + "). Champs : phaseStart / t = secondes, view = vue affichee (simple contexte).\n" + line + "\n"); bool vu = false;
      if (art) {
        if (mk || cl) _aiSession = "";   // une session neuve par phase
        string be = MixBackup(root, mixDir, bk); input.Append(be.Length == 0 ? "\nSauvegarde faite par le serveur : clean/backups/" + bkId + " (champ « backup » du rapport : " + bkId + ").\n" : "\nSauvegarde impossible (" + be + ") : signale-le.\n");
        input.Append("\n===== REGLES A APPLIQUER =====\n" + DocSection(root, "Dessiner avec les barres") + "\n" + DocSection(root, "Placement par le son") + "\n"); if (!mk) input.Append("\n" + DocSection(root, "Nettoyer une phase") + "\n");
        string br = Brief(root, mixDir, st); if (br.Length > 0) input.Append("\n===== FICHE DE LA PHASE (son, coups forts, stems et cotes) =====\n" + br + "\n");
        AiNote("Je regarde la phase telle qu'elle est aujourd'hui…"); string e0 = Controle(root, mix, st.ToString(), bk, "avant"); vu = e0.Length == 0;
        input.Append("\n===== LA PHASE AUJOURD'HUI : ouvre ces images avec Read avant de decider =====\n" + CtlLegend + CtlText(bk, "avant", e0));
        if (mk || ap) input.Append(vu ? "\nApres ta reponse, le serveur reconstruit la page et te montre le resultat en images et en mesures : tu pourras corriger.\n" : "\nLe serveur ne pourra pas te montrer le resultat : dis-le dans ta reponse.\n");
      }
      if (_aiStop) { _aiError = "Interrompu."; return; }
      if (!RunClaude(root, input.ToString(), art ? "opus" : "", out result, out error)) { _aiError = error; if (!(mk || ap)) return; }
      string first = result, note = ""; RunPsIn(root, "build.ps1", out result, result); bool coupe = error.Length > 0;
      if ((mk || ap) && vu) {
        int max = mk ? 3 : 2; bool bon = false; string e1 = "", autres = "";
        for (int i = 1; i <= max + 1; i++) {   // dernier tour : contrôle seul, pour ne jamais laisser une page cassée
          if (i <= max && !coupe) AiNote("Contrôle " + i + " : je regarde le résultat…");
          Thread.Sleep(1500); string pre = "apres-" + i; e1 = Controle(root, mix, st.ToString(), bk, pre); autres = e1.Length == 0 ? CtlOthers(bk, pre, num) : "";
          if (i > max || coupe || _aiStop) break;
          string q = "CONTROLE " + i + " sur " + max + ". Voici la phase apres tes changements ; ouvre ces images avec Read et compare-les aux images « avant ».\n" + CtlText(bk, pre, e1) + autres + (mk ?
            "\nVerifie point par point : chaque chose nommee dans le texte se reconnait sans lire le texte ; les couleurs sont celles du texte ; le debut, le milieu et la fin different si le texte dit que ca evolue ; ni dome vide, ni grille ou tout brille pareil ; un effet neuf se voit vraiment ; les transitions sont continues ; aucune erreur, aucune image invalide." :
            "\nVerifie point par point : chaque probleme confirme est corrige ; les transitions sont continues ; la lumiere moyenne reste proche d'avant ; aucun effet ni event n'a disparu ; aucune erreur, aucune image invalide.") +
            "\nSi quelque chose ne va pas, corrige-le maintenant dans les fichiers et dis en une ou deux phrases ce que tu as change. Si tout est juste, ne modifie rien et commence ta reponse par le mot CONFORME.\n";
          string r2; if (!RunClaude(root, q, "opus", out r2, out error)) { coupe = true; note = "\n⚠ Contrôle interrompu : " + error; RunPsIn(root, "build.ps1", out q, ""); continue; }
          if (r2.TrimStart().StartsWith("CONFORME") && e1.Length == 0 && !autres.StartsWith("ATTENTION")) { bon = true; note += "\nContrôle " + i + " : conforme." + r2.TrimStart().Substring(8).TrimStart('.', ' ', ':', '\n').Insert(0, " "); break; }
          note += "\nContrôle " + i + " : " + r2.Trim(); RunPsIn(root, "build.ps1", out q, "");
        }
        if (e1.Length > 0) { MixRestore(root, mixDir, bk); _aiError = "La page ne s'affichait plus après ces changements : l'état d'avant a été remis (" + e1.Split('\n')[0] + ")."; return; }
        if (autres.StartsWith("ATTENTION")) note += "\n⚠ D'autres phases ont changé aussi (" + autres.Substring(autres.LastIndexOf(':') + 1).Trim() + ") : à vérifier, ou à reprendre dans la sauvegarde clean/backups/" + bkId + ".";
        if (!bon && !coupe) note += "\n⚠ Dernières corrections non relues par l'IA : à juger à l'œil.";
      } else if (coupe) return;
      if (mk && !_aiStop && !coupe) MarkDone(mixDir, st);
      _aiError = coupe ? _aiError : ""; result = (result + note).Trim(); if (result.Length == 0) result = first;
      string dj = Path.Combine(mixDir, "prompts-done.json"); string done = File.Exists(dj) ? File.ReadAllText(dj, Encoding.UTF8).Trim().TrimStart('﻿') : "{}";
      if (!done.EndsWith("}")) done = "{}";
      string head = done.Substring(0, done.Length - 1).TrimEnd(); string sum = result.Length > 300 ? result.Substring(0, 300) : result;
      File.WriteAllText(dj, head + (head.EndsWith("{") ? "\n" : ",\n") + "    \"" + id + "\":  " + Json(sum) + "\n}", new UTF8Encoding(false));
      lock (_aiLines) { _aiLines.Add("RESULT" + result); }
    } finally { _aiProc = null; _aiCurrent = 0; }
  }
  static void RunPsIn(string root, string script, out string result, string claudeText) {   // reconstruit la page ; l'échec est ajouté à la réponse
    var psi = new System.Diagnostics.ProcessStartInfo("powershell.exe", "-NoProfile -ExecutionPolicy Bypass -File \"" + Path.Combine(root, script) + "\""); psi.UseShellExecute = false; psi.CreateNoWindow = true;
    using (var p = System.Diagnostics.Process.Start(psi)) { p.WaitForExit(120000); result = claudeText + (p.HasExited && p.ExitCode == 0 ? "" : "\n⚠ La reconstruction de la page a échoué."); }
  }
  static string AiStatus(string root) {
    List<string> l; lock (_aiLines) { l = new List<string>(_aiLines); }
    return "{\"connected\":" + (_aiOn ? "true" : "false") + ",\"external\":" + (ExternalAi(root) ? "true" : "false") + ",\"busy\":" + (_aiCurrent != 0 ? "true" : "false") + ",\"prompt\":" + Json(_aiText) + ",\"error\":" + Json(_aiError) + ",\"lines\":" + JsonList(l) + "}";
  }
  // ---- Enregistrement vidéo hors ligne : la page envoie des images JPEG, ffmpeg les assemble avec le son en MP4 (dossier mixes/<mix>/exports) ----
  static System.Diagnostics.Process _rec; static Stream _recIn; static string _recOut = ""; static int _recFrames = 0; static StringBuilder _recLog = new StringBuilder(); static object _recLock = new object();
  static string FindFfmpeg() {
    string pa = Environment.GetEnvironmentVariable("PATH") ?? "";
    foreach (string d in pa.Split(';')) { try { if (d.Trim().Length == 0) continue; string f = Path.Combine(d.Trim(), "ffmpeg.exe"); if (File.Exists(f)) return f; } catch (Exception) { } }
    try { string pk = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? "", "Microsoft\\WinGet\\Packages"); if (Directory.Exists(pk)) { string[] fs = Directory.GetFiles(pk, "ffmpeg.exe", SearchOption.AllDirectories); if (fs.Length > 0) return fs[0]; } } catch (Exception) { }
    return null;
  }
  static string CleanName(string s, string dflt) { if (s == null) return dflt; StringBuilder b = new StringBuilder(); foreach (char ch in s) { if (char.IsLetterOrDigit(ch) || ch == '-' || ch == '_') b.Append(ch); } return b.Length == 0 ? dflt : b.ToString(); }
  static string Ambi(HttpListenerContext c, string root) {   // fenêtre « Ambisonie » : toute la logique est dans tools/ambi.ps1
    var q = c.Request.QueryString; string act = CleanName(q["do"], "list"), mix = CleanName(q["mix"], ""), ff = FindFfmpeg();
    if (act == "run") return "KO action refusée";
    var psi = new System.Diagnostics.ProcessStartInfo("powershell.exe", "-NoProfile -STA -ExecutionPolicy Bypass -File \"" + Path.Combine(root, "tools", "ambi.ps1") + "\" -Do " + act + (mix.Length > 0 ? " -Mix " + mix : "") + (ff != null ? " -Ffmpeg \"" + ff + "\"" : "") + (CleanName(q["user"], "").Length > 0 ? " -User " + CleanName(q["user"], "") : ""));
    psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardInput = true; psi.RedirectStandardOutput = true; psi.StandardOutputEncoding = Encoding.UTF8;
    using (var p = System.Diagnostics.Process.Start(psi)) {
      byte[] body; using (var ms = new MemoryStream()) { c.Request.InputStream.CopyTo(ms); body = ms.ToArray(); }
      p.StandardInput.BaseStream.Write(body, 0, body.Length); p.StandardInput.Close();
      string o = p.StandardOutput.ReadToEnd(); p.WaitForExit(300000); return o.Trim();
    }
  }
  static string Purge(HttpListenerContext c, string root) {   // « Purger les fichiers inutilisés » : toute la logique est dans tools/purge.ps1 (aperçu, puis corbeille)
    var q = c.Request.QueryString; string act = CleanName(q["do"], "list"), mix = CleanName(q["mix"], ""); if (mix.Length == 0 || (act != "list" && act != "go")) return "KO requête refusée";
    if (act == "go" && Busy()) return "KO une analyse ou une conversion est en cours";
    var psi = new System.Diagnostics.ProcessStartInfo("powershell.exe", "-NoProfile -ExecutionPolicy Bypass -File \"" + Path.Combine(root, "tools", "purge.ps1") + "\" -Do " + act + " -Mix " + mix);
    psi.UseShellExecute = false; psi.CreateNoWindow = true; psi.RedirectStandardInput = true; psi.RedirectStandardOutput = true; psi.StandardOutputEncoding = Encoding.UTF8;
    using (var p = System.Diagnostics.Process.Start(psi)) {
      byte[] body; using (var ms = new MemoryStream()) { c.Request.InputStream.CopyTo(ms); body = ms.ToArray(); }
      p.StandardInput.BaseStream.Write(body, 0, body.Length); p.StandardInput.Close();
      string o = p.StandardOutput.ReadToEnd(); p.WaitForExit(300000); return o.Trim();
    }
  }
  // ---------- Onglet COMPARER : versions des animations (fxmap.js + layers.js) gardées dans mixes/<mix>/variants/<nom>/ (local, jamais publié) ----------
  static string ReadVer(string d, string f) { string p = Path.Combine(d, f); return File.Exists(p) ? File.ReadAllText(p, Encoding.UTF8).Replace("\r", "").Trim() : ""; }
  static bool SameVer(string a, string b) { return ReadVer(a, "fxmap.js") == ReadVer(b, "fxmap.js") && ReadVer(a, "layers.js") == ReadVer(b, "layers.js"); }
  static void CopyVer(string from, string to) { Directory.CreateDirectory(to); foreach (string f in new string[] { "fxmap.js", "layers.js" }) { string s = Path.Combine(from, f), t = Path.Combine(to, f); if (File.Exists(s)) File.Copy(s, t, true); else if (File.Exists(t)) File.Delete(t); } }
  static void AutoSnap(string md, string vd) {   // état actuel gardé s'il diffère de la dernière version automatique ; 12 au plus
    var autos = new List<string>(Directory.GetDirectories(vd, "auto-*")); autos.Sort(StringComparer.Ordinal);
    if (autos.Count > 0 && SameVer(autos[autos.Count - 1], md)) return;
    string d = Path.Combine(vd, "auto-" + DateTime.Now.ToString("yyyyMMdd-HHmmss")); CopyVer(md, d); autos.Add(d);
    for (int i = 0; i < autos.Count - 12; i++) Directory.Delete(autos[i], true);
  }
  static string GitLog(string mixes, string mix) { int code; string o = Git(mixes, "log -13 --format=%h;%cd;%an;%s --date=format:%Y%m%d%H%M -- \"" + mix + "/fxmap.js\"", out code); return code == 0 ? o : ""; }
  static void FromGit(string mixes, string mix, string hash, string dir) {
    foreach (string f in new string[] { "fxmap.js", "layers.js" }) { int code; string t = Git(mixes, "show \"" + hash + ":" + mix + "/" + f + "\"", out code); if (code == 0) File.WriteAllText(Path.Combine(dir, f), t + "\n", new UTF8Encoding(false)); }
  }
  static void Item(StringBuilder sb, string n, string date, bool same, string who = "", string msg = "") { if (sb.Length > 1) sb.Append(','); sb.Append("{\"name\":\"" + n + "\",\"d\":\"" + date + "\",\"same\":" + (same ? "true" : "false") + ",\"who\":" + Json(who) + ",\"msg\":" + Json(msg) + "}"); }
  static string Versions(HttpListenerContext c, string root) {
    var q = c.Request.QueryString; string act = CleanName(q["do"], "list"), mix = CleanName(q["mix"], ""), name = CleanName(q["name"], "");
    if (mix.Length == 0) return "KO mix manquant";
    lock (Lock) {
      string mixes = Path.Combine(root, "mixes"), md = Path.Combine(mixes, mix), vd = Path.Combine(md, "variants");
      if (!File.Exists(Path.Combine(md, "fxmap.js"))) return "KO mix introuvable";
      Directory.CreateDirectory(vd); AutoSnap(md, vd);
      if (act == "open") {   // version de l'historique : recopiée dans variants/ au moment où on la regarde
        string od = Path.Combine(vd, name);
        if (name.StartsWith("git-")) { string h = name.Substring(4); if (!Regex.IsMatch(h, "^[0-9a-f]{4,40}$")) return "KO version invalide"; Directory.CreateDirectory(od); FromGit(mixes, mix, h, od); }
        else if (name.StartsWith("sauv-")) { string bk = Path.Combine(md, "clean", "backups", name.Substring(5)); if (name.Length < 6 || !Directory.Exists(bk)) return "KO sauvegarde introuvable"; CopyVer(md, od);
          foreach (string f in new string[] { "fxmap.js", "layers.js" }) { string bf = Path.Combine(bk, f); if (File.Exists(bf)) File.Copy(bf, Path.Combine(od, f), true); } }
      } else if (act == "save") {
        if (name.Length == 0 || name.Length > 30 || name.StartsWith("auto-") || name == "publiee") return "KO nom invalide";
        CopyVer(md, Path.Combine(vd, name));
      } else if (act == "restore") {
        string src = Path.Combine(vd, name); if (name.Length == 0 || !File.Exists(Path.Combine(src, "fxmap.js"))) return "KO version introuvable";
        if (ReadVer(src, "fxmap.js").IndexOf("window.FXMAP", StringComparison.Ordinal) < 0) return "KO version invalide";
        foreach (string f in new string[] { "fxmap.js", "layers.js" }) if (File.Exists(Path.Combine(src, f))) File.Copy(Path.Combine(src, f), Path.Combine(md, f), true);
      } else if (act == "list") {
        int code; string fx = Git(mixes, "show \"HEAD:" + mix + "/fxmap.js\"", out code);
        if (code == 0) { string pd = Path.Combine(vd, "publiee"); Directory.CreateDirectory(pd); File.WriteAllText(Path.Combine(pd, "fxmap.js"), fx + "\n", new UTF8Encoding(false));
          string ly = Git(mixes, "show \"HEAD:" + mix + "/layers.js\"", out code); if (code == 0) File.WriteAllText(Path.Combine(pd, "layers.js"), ly + "\n", new UTF8Encoding(false)); }
      } else return "KO action inconnue";
      if (act == "list" || act == "save") try { RunPs(root, "rotate-saves.ps1", "-Mix " + mix, 60000); } catch (Exception) { }   // 5 dernières sauvegardes par mix, les plus anciennes à la corbeille
      var sb = new StringBuilder("[");
      foreach (string d in Directory.GetDirectories(vd)) { if (!File.Exists(Path.Combine(d, "fxmap.js"))) continue; string n = Path.GetFileName(d); if (CleanName(n, "") != n || n.StartsWith("git-") || n.StartsWith("sauv-")) continue;
        Item(sb, n, File.GetLastWriteTime(Path.Combine(d, "fxmap.js")).ToString("yyyyMMddHHmm"), SameVer(d, md)); }
      foreach (string line in GitLog(mixes, mix).Split('\n')) { string[] p = line.Trim().Split(new char[] { ';' }, 4); if (p.Length == 4 && Regex.IsMatch(p[0], "^[0-9a-f]+$")) Item(sb, "git-" + p[0], p[1], false, p[2], p[3]); }
      string bks = Path.Combine(md, "clean", "backups");
      if (Directory.Exists(bks)) foreach (string d in Directory.GetDirectories(bks)) { string n = Path.GetFileName(d), fx = Path.Combine(d, "fxmap.js"), ly = Path.Combine(d, "layers.js");
        if (CleanName(n, "") != n || (!File.Exists(fx) && !File.Exists(ly))) continue;
        bool same = (!File.Exists(fx) || ReadVer(d, "fxmap.js") == ReadVer(md, "fxmap.js")) && (!File.Exists(ly) || ReadVer(d, "layers.js") == ReadVer(md, "layers.js"));
        Item(sb, "sauv-" + n, File.GetLastWriteTime(File.Exists(fx) ? fx : ly).ToString("yyyyMMddHHmm"), same); }
      return sb.Append(']').ToString();
    }
  }
  static string RecHandle(HttpListenerContext c, string ap, string root) {
    if (ap == "/api/rec-ambi") { try { return Ambi(c, root); } catch (Exception ex) { return "KO " + ex.Message; } }
    lock (_recLock) {
      var q = c.Request.QueryString; var inv = System.Globalization.CultureInfo.InvariantCulture;
      if (ap == "/api/rec-start") {
        if (_rec != null && !_rec.HasExited) return "KO un enregistrement est déjà en cours";
        string ff = FindFfmpeg(); if (ff == null) return "KO ffmpeg introuvable (installe-le ou ajoute-le au PATH)";
        string mix = CleanName(q["mix"], ""); if (mix.Length == 0) return "KO mix manquant";
        string name = CleanName(q["name"], "video"); double fps = double.Parse(q["fps"] ?? "30", inv), from = double.Parse(q["from"] ?? "0", inv), dur = double.Parse(q["dur"] ?? "10", inv);
        string dir = Path.Combine(Path.Combine(Path.Combine(root, "mixes"), mix), "exports"); string dq = q["dir"];
        if (!string.IsNullOrEmpty(dq) && Directory.Exists(dq)) dir = dq; else Directory.CreateDirectory(dir);   // dossier choisi par « Select output », sinon mixes/<mix>/exports
        _recOut = Path.Combine(dir, name + ".mp4");
        for (int kk = 2; File.Exists(_recOut) && kk < 100; kk++) { _recOut = Path.Combine(dir, name + "_" + kk + ".mp4"); }   // ne jamais écraser une vidéo déjà enregistrée : _2, _3… (la page reprend le nom retenu)
        string aud = (q["audio"] ?? "").Replace('/', '\\'); string audPath = "";
        if (aud.Length > 0 && aud.IndexOf("..") < 0) audPath = Path.Combine(Path.Combine(Path.Combine(root, "mixes"), mix), aud);
        string hqA = q["audiohq"];   // son de meilleure qualité (WAV, FLAC…) choisi dans l'outil : remplace le son du mix pour la vidéo
        if (!string.IsNullOrEmpty(hqA)) {
          string ehq = Path.GetExtension(hqA).ToLowerInvariant();
          if (!File.Exists(hqA)) return "KO le fichier son choisi est introuvable : " + hqA;
          if (Array.IndexOf(new string[] { ".wav", ".flac", ".aif", ".aiff", ".m4a", ".mp3", ".ogg", ".opus", ".wma" }, ehq) < 0) return "KO format de son non reconnu : " + ehq;
          audPath = hqA;
        }
        bool hasAud = audPath.Length > 0 && File.Exists(audPath);
        StringBuilder a = new StringBuilder();
        a.Append("-y -f image2pipe -framerate ").Append(fps.ToString(inv)).Append(" -c:v mjpeg -i - ");
        if (hasAud) a.Append("-ss ").Append(from.ToString(inv)).Append(" -t ").Append(dur.ToString(inv)).Append(" -i \"").Append(audPath).Append("\" -map 0:v -map 1:a -c:a aac -b:a 320k -ar 48000");
        // réglages pour une lecture fluide partout (téléphone, WhatsApp, navigateur) : profil High niveau 4.1, débit plafonné (le grain fait exploser les pointes), images clés toutes les 2 s, cadence constante, couleurs BT.709 correctement étiquetées
        a.Append(" -vf \"scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p\" -c:v libx264 -preset slow -profile:v high -level 4.1 -crf 20 -maxrate 9M -bufsize 18M -g ").Append(((int)Math.Round(fps * 2)).ToString()).Append(" -bf 2 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -r ").Append(fps.ToString(inv)).Append(" -fps_mode cfr -movflags +faststart ");
        if (hasAud) a.Append("-shortest ");
        a.Append("\"").Append(_recOut).Append("\"");
        var psi = new System.Diagnostics.ProcessStartInfo(ff, a.ToString()); psi.UseShellExecute = false; psi.RedirectStandardInput = true; psi.RedirectStandardError = true; psi.CreateNoWindow = true;
        _recLog.Length = 0; _recFrames = 0; _rec = System.Diagnostics.Process.Start(psi); _recIn = _rec.StandardInput.BaseStream;
        _rec.ErrorDataReceived += delegate(object so, System.Diagnostics.DataReceivedEventArgs ev) { if (ev.Data != null) { lock (_recLog) { _recLog.AppendLine(ev.Data); if (_recLog.Length > 4000) _recLog.Remove(0, _recLog.Length - 3000); } } };
        _rec.BeginErrorReadLine();
        return "OK " + _recOut;
      }
      if (ap == "/api/rec-frame") {
        if (_rec == null || _rec.HasExited) return "KO ffmpeg arrêté";
        byte[] bb; using (MemoryStream ms = new MemoryStream()) { c.Request.InputStream.CopyTo(ms); bb = ms.ToArray(); }
        try { _recIn.Write(bb, 0, bb.Length); _recIn.Flush(); _recFrames++; } catch (Exception ex) { return "KO " + ex.Message; }
        return "OK " + _recFrames;
      }
      if (ap == "/api/rec-pick") {   // boîte de dialogue Windows « choisir un dossier » (le serveur tourne sur le même PC)
        try {
          string scr = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.Form; $f.TopMost = $true; $f.ShowInTaskbar = $false; $f.Opacity = 0; $f.StartPosition = 'CenterScreen'; $f.Show(); $f.Activate(); $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Dossier d export des videos'; if ($d.ShowDialog($f) -eq 'OK') { [Console]::Out.Write($d.SelectedPath) }";
          string enc = Convert.ToBase64String(Encoding.Unicode.GetBytes(scr));
          var pp = new System.Diagnostics.ProcessStartInfo("powershell.exe", "-NoProfile -STA -ExecutionPolicy Bypass -EncodedCommand " + enc); pp.UseShellExecute = false; pp.RedirectStandardOutput = true; pp.CreateNoWindow = true;
          using (var pr = System.Diagnostics.Process.Start(pp)) { string o = pr.StandardOutput.ReadToEnd(); pr.WaitForExit(300000); return o.Trim(); }
        } catch (Exception ex) { return "KO " + ex.Message; }
      }
      if (ap == "/api/rec-pick-audio") {   // boîte de dialogue Windows « choisir un fichier son » (le serveur tourne sur le même PC)
        try {
          string scrA = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.Form; $f.TopMost = $true; $f.ShowInTaskbar = $false; $f.Opacity = 0; $f.StartPosition = 'CenterScreen'; $f.Show(); $f.Activate(); $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Title = 'Son de meilleure qualite (WAV, FLAC...)'; $d.Filter = 'Son (*.wav;*.flac;*.aif;*.aiff;*.m4a;*.mp3;*.ogg;*.opus)|*.wav;*.flac;*.aif;*.aiff;*.m4a;*.mp3;*.ogg;*.opus|Tous les fichiers|*.*'; if ($d.ShowDialog($f) -eq 'OK') { [Console]::Out.Write($d.FileName) }";
          string encA = Convert.ToBase64String(Encoding.Unicode.GetBytes(scrA));
          var ppA = new System.Diagnostics.ProcessStartInfo("powershell.exe", "-NoProfile -STA -ExecutionPolicy Bypass -EncodedCommand " + encA); ppA.UseShellExecute = false; ppA.RedirectStandardOutput = true; ppA.CreateNoWindow = true;
          using (var prA = System.Diagnostics.Process.Start(ppA)) { string oA = prA.StandardOutput.ReadToEnd(); prA.WaitForExit(300000); return oA.Trim(); }
        } catch (Exception ex) { return "KO " + ex.Message; }
      }
      if (ap == "/api/rec-open") {   // ouvre le dossier d'export dans l'Explorateur Windows (dossier choisi par « Select output », sinon mixes/<mix>/exports)
        try {
          string mixO = CleanName(q["mix"], ""); if (mixO.Length == 0) return "KO mix manquant";
          string dirO = Path.Combine(Path.Combine(Path.Combine(root, "mixes"), mixO), "exports"); string dqO = q["dir"];
          if (!string.IsNullOrEmpty(dqO) && Directory.Exists(dqO)) dirO = dqO; else Directory.CreateDirectory(dirO);
          System.Diagnostics.Process.Start("explorer.exe", "\"" + dirO + "\"");
          try { string leaf = new DirectoryInfo(dirO).Name.Replace("'", ""); var pa = new System.Diagnostics.ProcessStartInfo("powershell.exe", "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command \"Start-Sleep -Milliseconds 900; (New-Object -ComObject WScript.Shell).AppActivate('" + leaf + "')\""); pa.UseShellExecute = false; pa.CreateNoWindow = true; System.Diagnostics.Process.Start(pa); } catch { }   // met la fenêtre de l'Explorateur au premier plan (devant le navigateur)
          return "OK " + dirO;
        } catch (Exception ex) { return "KO " + ex.Message; }
      }
      if (ap == "/api/rec-text") {   // petit fichier texte (liste de chapitres) : dans le dossier du mix (where=mix) ou dans le dossier d'export
        string mixT = CleanName(q["mix"], ""); if (mixT.Length == 0) return "KO mix manquant";
        string nameT = CleanName(q["name"], "chapitres"); string txT;
        using (StreamReader srT = new StreamReader(c.Request.InputStream, new UTF8Encoding(false))) txT = srT.ReadToEnd();
        if (txT.Length > 200000) return "KO texte trop long";
        string mixDirT = Path.Combine(Path.Combine(root, "mixes"), mixT); string dirT = (q["where"] == "mix") ? mixDirT : (q["dir"] ?? "");
        if (string.IsNullOrEmpty(dirT) || !Directory.Exists(dirT)) { dirT = Path.Combine(mixDirT, "exports"); Directory.CreateDirectory(dirT); }
        string fT = Path.Combine(dirT, nameT + ".txt"); File.WriteAllText(fT, txT, new UTF8Encoding(false)); return "OK " + fT;
      }
      if (ap == "/api/rec-end") { try { if (_recIn != null) _recIn.Close(); } catch (Exception) { } return "OK"; }
      if (ap == "/api/rec-cancel") { try { if (_rec != null && !_rec.HasExited) _rec.Kill(); } catch (Exception) { } return "OK"; }
      if (ap == "/api/rec-status") {
        bool run = _rec != null && !_rec.HasExited; int code = (_rec != null && _rec.HasExited) ? _rec.ExitCode : -1; string lg; lock (_recLog) { lg = _recLog.ToString(); }
        return "{\"running\":" + (run ? "true" : "false") + ",\"frames\":" + _recFrames + ",\"exit\":" + code + ",\"out\":" + Json(_recOut) + ",\"log\":" + Json(lg.Length > 600 ? lg.Substring(lg.Length - 600) : lg) + "}";
      }
      return "KO route inconnue";
    }
  }
  static void Handle(HttpListenerContext c, string root) {
    try {
      string ap = c.Request.Url.AbsolutePath, og = c.Request.Headers["Origin"];
      if (c.Request.HttpMethod == "POST" && !string.IsNullOrEmpty(og) && og != "http://localhost:" + _port && og != "http://127.0.0.1:" + _port) { c.Response.StatusCode = 403; c.Response.Close(); return; }   // un autre site ouvert dans le navigateur ne peut ni écrire dans un mix ni parler à l'IA
      if (ap == "/api/ping" || ap == "/api/bye") { string wid = c.Request.QueryString["w"] ?? ""; if (Regex.IsMatch(wid, @"^[A-Za-z0-9]{4,40}$")) { lock (_wins) { if (ap == "/api/ping") { _wins[wid] = NowMs(); _winSeen = true; } else if (_wins.Remove(wid)) _lastGone = NowMs(); } } byte[] pb = Encoding.UTF8.GetBytes("ok"); c.Response.ContentType = "text/plain"; c.Response.OutputStream.Write(pb, 0, pb.Length); c.Response.Close(); return; }
      if (ap == "/api/quit") { string qr = (c.Request.Headers["X-Animadome"] != "1" || c.Request.HttpMethod != "POST") ? "KO" : "ok"; byte[] qb = Encoding.UTF8.GetBytes(qr); c.Response.OutputStream.Write(qb, 0, qb.Length); c.Response.Close(); if (qr == "ok") { new Thread(() => { Thread.Sleep(300); Environment.Exit(0); }).Start(); } return; }
      if (ap == "/api/ai-status") { bool aiAlive = _aiOn; try { string hb = Path.Combine(root, ".ai-alive"); if (!aiAlive && File.Exists(hb)) aiAlive = (DateTime.UtcNow - File.GetLastWriteTimeUtc(hb)).TotalSeconds < 90; } catch (Exception) { } byte[] aib = Encoding.UTF8.GetBytes(aiAlive ? "1" : "0"); c.Response.ContentType = "text/plain"; c.Response.Headers["Cache-Control"] = "no-store"; c.Response.ContentLength64 = aib.Length; c.Response.OutputStream.Write(aib, 0, aib.Length); c.Response.Close(); return; }   // une IA est « branchée » tant que le veilleur watch-requests.ps1 a donné signe de vie (fichier .ai-alive) il y a moins de 90 s
      if (ap == "/api/tools-status" || ap == "/api/tool-install" || ap == "/api/tool-install-status") { string tr = c.Request.Headers["X-Animadome"] != "1" ? "KO requête refusée" : ap == "/api/tools-status" ? ToolsStatus(root) : ap == "/api/tool-install" ? (c.Request.HttpMethod == "POST" ? ToolInstall(root, c.Request.QueryString["tool"]) : "KO POST requis") : ToolInstallStatus(); byte[] tb = Encoding.UTF8.GetBytes(tr); c.Response.ContentType = (tr.StartsWith("{") ? "application/json" : "text/plain") + "; charset=utf-8"; c.Response.Headers["Cache-Control"] = "no-store"; c.Response.ContentLength64 = tb.Length; c.Response.OutputStream.Write(tb, 0, tb.Length); c.Response.Close(); return; }
      if (ap == "/api/anim-versions") { string vr; try { vr = (c.Request.Headers["X-Animadome"] != "1" || c.Request.HttpMethod != "POST") ? "KO requête refusée" : Versions(c, root); } catch (Exception exv) { vr = "KO " + exv.Message; } byte[] vb = Encoding.UTF8.GetBytes(vr); c.Response.ContentType = "text/plain; charset=utf-8"; c.Response.Headers["Cache-Control"] = "no-store"; c.Response.ContentLength64 = vb.Length; c.Response.OutputStream.Write(vb, 0, vb.Length); c.Response.Close(); return; }
      if (ap == "/api/purge") { string pr; try { pr = (c.Request.Headers["X-Animadome"] != "1" || c.Request.HttpMethod != "POST") ? "KO requête refusée" : Purge(c, root); } catch (Exception exp) { pr = "KO " + exp.Message; } byte[] prb = Encoding.UTF8.GetBytes(pr); c.Response.ContentType = "text/plain; charset=utf-8"; c.Response.ContentLength64 = prb.Length; c.Response.OutputStream.Write(prb, 0, prb.Length); c.Response.Close(); return; }
      if (ap.StartsWith("/api/rec-")) { string rr = (c.Request.Headers["X-Animadome"] != "1" || c.Request.HttpMethod != "POST") ? "KO requête refusée" : RecHandle(c, ap, root); byte[] rrb = Encoding.UTF8.GetBytes(rr); c.Response.ContentType = (ap == "/api/rec-status" ? "application/json" : "text/plain") + "; charset=utf-8"; c.Response.ContentLength64 = rrb.Length; c.Response.OutputStream.Write(rrb, 0, rrb.Length); c.Response.Close(); return; }
      if (ap == "/api/yt") { string yr; try { yr = c.Request.Headers["X-Animadome"] != "1" || c.Request.HttpMethod != "POST" ? "KO requête refusée" : Yt(c, root); } catch (Exception ex1) { yr = "KO erreur : " + ex1.Message; } byte[] yb = Encoding.UTF8.GetBytes(yr); c.Response.ContentType = (yr.StartsWith("{") ? "application/json" : "text/plain") + "; charset=utf-8"; c.Response.Headers["Cache-Control"] = "no-store"; c.Response.ContentLength64 = yb.Length; c.Response.OutputStream.Write(yb, 0, yb.Length); c.Response.Close(); return; }
      if (ap == "/api/controle" || ap == "/api/controle-lancer") {   // images d'une phase pour l'IA ; « lancer » : appelé par tools/controle.ps1 (IA extérieure)
        string kr; try {
          if (c.Request.Headers["X-Animadome"] != "1" || c.Request.HttpMethod != "POST") kr = "KO requête refusée"; else if (ap == "/api/controle") kr = CtlReceive(c);
          else { string kx = c.Request.QueryString["mix"] ?? "", ks = c.Request.QueryString["phase"] ?? "", kn = c.Request.QueryString["nom"] ?? "", kd = Path.Combine(root, "mixes", kx);
            if (!Regex.IsMatch(kx, "^[A-Za-z0-9_-]{1,40}$") || !Regex.IsMatch(ks, "^\\d{1,5}$") || !Regex.IsMatch(kn, "^[a-z0-9-]{1,30}$") || !Directory.Exists(kd)) kr = "KO paramètres"; else { kd = Path.Combine(kd, "clean", "backups", "controle-" + ks); string ke = Controle(root, kx, ks, kd, kn); kr = CtlText(kd, kn, ke) + (kn == "avant" ? "" : CtlOthers(kd, kn, "")); } }
        } catch (Exception kex) { kr = "KO " + kex.Message; }
        byte[] kb = Encoding.UTF8.GetBytes(kr); c.Response.ContentType = "text/plain; charset=utf-8"; c.Response.ContentLength64 = kb.Length; c.Response.OutputStream.Write(kb, 0, kb.Length); c.Response.Close(); return;
      }
      if (ap == "/api/titres") { string tt; try { tt = c.Request.Headers["X-Animadome"] != "1" || c.Request.HttpMethod != "POST" ? "KO requête refusée" : Titres(root, c.Request.QueryString["do"] ?? "status", c.Request.QueryString["mix"]); } catch (Exception ex3) { tt = "KO erreur : " + ex3.Message; } byte[] tb = Encoding.UTF8.GetBytes(tt); c.Response.ContentType = (tt.StartsWith("{") ? "application/json" : "text/plain") + "; charset=utf-8"; c.Response.Headers["Cache-Control"] = "no-store"; c.Response.ContentLength64 = tb.Length; c.Response.OutputStream.Write(tb, 0, tb.Length); c.Response.Close(); return; }
      if (ap == "/api/ai") { string ar; try { ar = c.Request.Headers["X-Animadome"] != "1" || c.Request.HttpMethod != "POST" ? "KO requête refusée" : Ai(c.Request.QueryString["do"] ?? "status", root); } catch (Exception ex2) { ar = "KO erreur : " + ex2.Message; } byte[] arb = Encoding.UTF8.GetBytes(ar); c.Response.ContentType = (ar.StartsWith("{") ? "application/json" : "text/plain") + "; charset=utf-8"; c.Response.Headers["Cache-Control"] = "no-store"; c.Response.ContentLength64 = arb.Length; c.Response.OutputStream.Write(arb, 0, arb.Length); c.Response.Close(); return; }
      if (ap == "/api/upload") {
        string up = c.Request.Headers["X-Animadome"] != "1" || c.Request.HttpMethod != "POST" ? "KO requête refusée" : UploadFile(c, root, c.Request.QueryString["mix"], c.Request.QueryString["kind"], c.Request.QueryString["name"], c.Request.QueryString["reset"] == "1");
        byte[] ub = Encoding.UTF8.GetBytes(up); c.Response.ContentType = "text/plain; charset=utf-8"; c.Response.ContentLength64 = ub.Length; c.Response.OutputStream.Write(ub, 0, ub.Length); c.Response.Close(); return;
      }
      if (ap == "/api/versions" || ap == "/api/publish" || ap == "/api/update" || ap == "/api/whoami" || ap == "/api/publish-phases" || ap == "/api/publish-list" || ap == "/api/save-mixfile" || ap == "/api/publish-remote" || ap == "/api/merge-context" || ap == "/api/analysis-check" || ap == "/api/analysis-start" || ap == "/api/analysis-status" || ap == "/api/mix-new") {
        // opérations Git : en-tête personnalisé exigé (une page web tierce ne peut pas l'envoyer sans autorisation du navigateur)
        string rs;
        if (c.Request.Headers["X-Animadome"] != "1") rs = "KO requête refusée";
        else {
          string bd = ""; if (c.Request.HttpMethod == "POST") using (var sr0 = new StreamReader(c.Request.InputStream, Encoding.UTF8)) bd = sr0.ReadToEnd();
          try { rs = ap == "/api/mix-new" ? (c.Request.HttpMethod == "POST" ? MixNew(bd, root) : "KO POST requis") : ap == "/api/versions" ? Versions(root) : ap == "/api/publish" ? Publish(bd, root) : ap == "/api/whoami" ? WhoAmI(root) : ap == "/api/publish-phases" ? PublishPhases(bd, root, c.Request.QueryString["mix"]) : ap == "/api/publish-list" ? PublishList(root, c.Request.QueryString["mix"], c.Request.QueryString["pull"]) : ap == "/api/publish-remote" ? PublishRemote(root, c.Request.QueryString["mix"], c.Request.QueryString["known"], c.Request.QueryString["force"] == "1") : ap == "/api/analysis-check" ? AnalysisCheck(root, c.Request.QueryString["stems"] == "1") : ap == "/api/analysis-start" ? AnalysisStart(root, c.Request.QueryString["mix"], c.Request.QueryString["tracks"] == "1") : ap == "/api/analysis-status" ? AnalysisStatus(root, c.Request.QueryString["mix"]) : ap == "/api/merge-context" ? MergeContext(root, c.Request.QueryString["mix"]) : ap == "/api/save-mixfile" ? SaveMixFile(bd, root, c.Request.QueryString["mix"], c.Request.QueryString["name"], c.Request.QueryString["backup"]) : Update(bd, root); } catch (Exception ex0) { rs = "KO erreur : " + ex0.Message; }
        }
        byte[] rb0 = Encoding.UTF8.GetBytes(rs); c.Response.ContentType = ((ap == "/api/versions" || ap == "/api/analysis-check" || ap == "/api/analysis-status") ? "application/json" : "text/plain") + "; charset=utf-8"; c.Response.ContentLength64 = rb0.Length;
        c.Response.OutputStream.Write(rb0, 0, rb0.Length); c.Response.Close(); return;
      }
      if (c.Request.HttpMethod == "POST" && (c.Request.Url.AbsolutePath == "/api/phase-text" || c.Request.Url.AbsolutePath == "/api/prompt" || c.Request.Url.AbsolutePath == "/api/event-time" || c.Request.Url.AbsolutePath == "/api/clean-report" || c.Request.Url.AbsolutePath == "/api/clean-undo")) {
        string body; using (var sr = new StreamReader(c.Request.InputStream, Encoding.UTF8)) body = sr.ReadToEnd();
        string res; try { string qd = c.Request.QueryString["dir"], qt = c.Request.QueryString["txt"];
        res = c.Request.Url.AbsolutePath == "/api/prompt" ? AppendPrompt(body, root, qd) : c.Request.Url.AbsolutePath == "/api/event-time" ? SaveEvt(body, root, qd) : c.Request.Url.AbsolutePath == "/api/clean-report" ? SaveClean(body, root, qd, c.Request.QueryString["phase"]) : c.Request.Url.AbsolutePath == "/api/clean-undo" ? UndoClean(root, qd, c.Request.QueryString["id"], qt) : SavePhase(body, root, qd, qt); } catch (Exception ex) { res = "erreur: " + ex.Message; }
        byte[] rb = Encoding.UTF8.GetBytes(res); c.Response.ContentType = "text/plain; charset=utf-8"; c.Response.ContentLength64 = rb.Length;
        c.Response.OutputStream.Write(rb, 0, rb.Length); c.Response.Close(); return;
      }
      string rel = Uri.UnescapeDataString(c.Request.Url.AbsolutePath).TrimStart('/'); if (rel == "") rel = "show.html";
      string full = Path.GetFullPath(Path.Combine(root, rel));
      if (full.StartsWith(root) && !File.Exists(full) && Regex.IsMatch(c.Request.Url.AbsolutePath, @"/(clean/phase-\d+\.json|layers\.js|graphs\.json)$")) { byte[] nb = Encoding.UTF8.GetBytes("null"); c.Response.ContentType = c.Request.Url.AbsolutePath.EndsWith(".js") ? "text/javascript" : "application/json"; c.Response.ContentLength64 = nb.Length; c.Response.OutputStream.Write(nb, 0, nb.Length); c.Response.Close(); return; }   // pas encore de rapport de nettoyage : réponse vide plutôt qu'une erreur 404 dans la console
      if (!full.StartsWith(root) || !File.Exists(full)) { c.Response.StatusCode = 404; c.Response.Close(); return; }
      using (var fs = new FileStream(full, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
        long len = fs.Length, start = 0, end = len - 1; string range = c.Request.Headers["Range"];
        c.Response.ContentType = Mime(full); c.Response.AddHeader("Accept-Ranges", "bytes");
        c.Response.AddHeader("Cache-Control", "no-cache");
        if (!string.IsNullOrEmpty(range) && range.StartsWith("bytes=")) {
          var p = range.Substring(6).Split('-'); if (p[0] != "") { start = long.Parse(p[0]); if (p.Length > 1 && p[1] != "") end = long.Parse(p[1]); } else if (p.Length > 1 && p[1] != "") start = Math.Max(0, len - long.Parse(p[1]));   // « -N » : les N derniers octets
          if (end >= len) end = len - 1; if (start > end) { c.Response.StatusCode = 416; c.Response.AddHeader("Content-Range", "bytes */" + len); c.Response.Close(); return; } c.Response.StatusCode = 206;
          c.Response.AddHeader("Content-Range", "bytes " + start + "-" + end + "/" + len);
        }
        long n = end - start + 1; c.Response.ContentLength64 = n; fs.Seek(start, SeekOrigin.Begin);
        byte[] buf = new byte[65536]; long left = n;
        while (left > 0) { int r = fs.Read(buf, 0, (int)Math.Min(buf.Length, left)); if (r <= 0) break; c.Response.OutputStream.Write(buf, 0, r); left -= r; }
      }
      c.Response.Close();
    } catch { try { c.Response.Abort(); } catch { } }
  }
}
'@
# Registre des mix : généré à partir de mixes\<nom>\mix.json (un dossier de mix = un projet ; mixes\ est son propre dépôt Git)
function Write-Mixes {
  $list = @()
  Get-ChildItem (Join-Path $root 'mixes') -Directory -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object {
    $mj = Join-Path $_.FullName 'mix.json'
    if (Test-Path $mj) { try { $o = [System.IO.File]::ReadAllText($mj, [System.Text.Encoding]::UTF8) | ConvertFrom-Json; $list += [ordered]@{ slug = $o.slug; title = $o.title; dir = ('mixes/' + $_.Name); audio = $o.audio; descriptif = $o.descriptif } } catch {} } }
  $js = 'window.MIXES=' + (ConvertTo-Json -InputObject @($list) -Depth 4) + ';'
  $mp = Join-Path $root 'mixes.js'
  if (-not (Test-Path $mp) -or [System.IO.File]::ReadAllText($mp) -ne $js) { [System.IO.File]::WriteAllText($mp, $js, (New-Object System.Text.UTF8Encoding($false))) }
}
Write-Mixes
[Srv]::Start($root, $Port)
function Get-Mixes { $t = [System.IO.File]::ReadAllText((Join-Path $root 'mixes.js'), [System.Text.Encoding]::UTF8); $m = [regex]::Match($t, '(\[.*\])', 'Singleline'); return ($m.Value | ConvertFrom-Json) }
$parser = Join-Path $root 'parse-descriptif.ps1'
$last = @{}
while ($true) {
  try {
    Write-Mixes
    foreach ($mx in (Get-Mixes)) {
      $dir = if ($mx.dir -eq '.') { $root } else { Join-Path $root ($mx.dir -replace '/', '\') }
      if (-not (Test-Path (Join-Path $dir 'prompts.jsonl')) -and (Test-Path $dir)) { New-Item (Join-Path $dir 'prompts.jsonl') -ItemType File | Out-Null }
      if (-not (Test-Path (Join-Path $dir 'prompts-done.json')) -and (Test-Path $dir)) { [System.IO.File]::WriteAllText((Join-Path $dir 'prompts-done.json'), '{}') }
      $txt = Join-Path $dir $mx.descriptif
      if (-not (Test-Path $txt)) { continue }
      $m = (Get-Item $txt).LastWriteTimeUtc
      if ($last[$mx.slug] -ne $m) { Start-Sleep -Milliseconds 300; & $parser -In $txt -Out (Join-Path $dir 'descriptif.json') | Out-Host; $last[$mx.slug] = $m }
    }
  } catch { Write-Host "Parse : $($_.Exception.Message)" }
  if ([Srv]::ShouldQuit()) { Write-Host 'Plus aucune page Animadôme ouverte : arrêt du serveur.'; break }
  Start-Sleep -Seconds 1
}