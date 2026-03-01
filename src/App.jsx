import { useEffect, useMemo, useState } from "react";
import { hasSupabaseConfig, supabase } from "./lib/supabase";

const DURUMLAR = ["beklemede", "devam", "tamamlandi"];

const EMPTY_FORM = {
  name: "",
  client: "",
  start_date: "",
  end_date: "",
  status: "beklemede"
};

function formatDate(dateString) {
  if (!dateString) return "-";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(dateString));
}

function AuthPanel({ onLoggedIn }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setMessage("Kayit basarili. E-posta dogrulamasi gerekiyorsa onaylayin.");
      }
      onLoggedIn();
    } catch (err) {
      setMessage(err.message || "Islem basarisiz oldu.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-card">
      <h1>Freelancer Proje Takip</h1>
      <p>Musteriler, projeler ve teslim tarihlerini tek ekrandan yonetin.</p>

      <form onSubmit={handleSubmit} className="auth-form">
        <label>
          E-posta
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>

        <label>
          Sifre
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={6}
          />
        </label>

        <button type="submit" disabled={loading}>
          {loading ? "Bekleyin..." : mode === "login" ? "Giris Yap" : "Kayit Ol"}
        </button>
      </form>

      <button
        type="button"
        className="text-button"
        onClick={() => setMode((prev) => (prev === "login" ? "signup" : "login"))}
      >
        {mode === "login"
          ? "Hesabin yok mu? Kayit ol"
          : "Zaten hesabin var mi? Giris yap"}
      </button>

      {message && <p className="message">{message}</p>}
    </div>
  );
}

function App() {
  const [session, setSession] = useState(null);
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [savingProject, setSavingProject] = useState(false);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("tum");
  const [clientFilter, setClientFilter] = useState("tum");

  useEffect(() => {
    if (!hasSupabaseConfig) return undefined;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user?.id) {
      setProjects([]);
      setLoadingProjects(false);
      return;
    }

    fetchProjects();
  }, [session?.user?.id]);

  async function fetchProjects() {
    if (!session?.user?.id) return;

    setLoadingProjects(true);
    setError("");

    const { data, error: fetchError } = await supabase
      .from("projects")
      .select("id, name, client, start_date, end_date, status")
      .eq("user_id", session.user.id)
      .order("end_date", { ascending: true });

    if (fetchError) {
      setError(fetchError.message);
      setLoadingProjects(false);
      return;
    }

    setProjects(data || []);
    setLoadingProjects(false);
  }

  async function handleAddProject(event) {
    event.preventDefault();
    if (!session?.user?.id) return;

    setSavingProject(true);
    setError("");

    const payload = {
      ...form,
      user_id: session.user.id
    };

    const { error: insertError } = await supabase.from("projects").insert(payload);

    if (insertError) {
      setError(insertError.message);
      setSavingProject(false);
      return;
    }

    setForm(EMPTY_FORM);
    setSavingProject(false);
    fetchProjects();
  }

  async function handleStatusChange(projectId, newStatus) {
    const { error: updateError } = await supabase
      .from("projects")
      .update({ status: newStatus })
      .eq("id", projectId)
      .eq("user_id", session.user.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    fetchProjects();
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  const clients = useMemo(() => {
    const unique = new Set(projects.map((p) => p.client).filter(Boolean));
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "tr"));
  }, [projects]);

  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      const statusOk = statusFilter === "tum" || project.status === statusFilter;
      const clientOk = clientFilter === "tum" || project.client === clientFilter;
      return statusOk && clientOk;
    });
  }, [projects, statusFilter, clientFilter]);

  const stats = useMemo(() => {
    const completed = projects.filter((p) => p.status === "tamamlandi").length;
    const active = projects.filter((p) => p.status === "devam").length;

    const today = new Date();
    const in7Days = new Date();
    in7Days.setDate(today.getDate() + 7);

    const upcoming = projects.filter((p) => {
      if (!p.end_date || p.status === "tamamlandi") return false;
      const due = new Date(p.end_date);
      return due >= new Date(today.toDateString()) && due <= in7Days;
    }).length;

    return { completed, active, upcoming };
  }, [projects]);

  if (!hasSupabaseConfig) {
    return (
      <main className="container">
        <div className="card warning">
          <h1>Supabase ayari eksik</h1>
          <p>
            <code>.env</code> dosyasina <code>VITE_SUPABASE_URL</code> ve
            <code> VITE_SUPABASE_ANON_KEY</code> ekleyin.
          </p>
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="auth-page">
        <AuthPanel onLoggedIn={fetchProjects} />
      </main>
    );
  }

  return (
    <main className="container">
      <header className="topbar">
        <div>
          <h1>Proje Takip Paneli</h1>
          <p>{session.user.email}</p>
        </div>
        <button type="button" className="secondary" onClick={handleSignOut}>
          Cikis Yap
        </button>
      </header>

      <section className="stats-grid">
        <article className="card stat">
          <h2>Aktif Projeler</h2>
          <p>{stats.active}</p>
        </article>
        <article className="card stat">
          <h2>Yaklasan Tarihler (7 gun)</h2>
          <p>{stats.upcoming}</p>
        </article>
        <article className="card stat">
          <h2>Tamamlanan</h2>
          <p>{stats.completed}</p>
        </article>
      </section>

      <section className="card">
        <h2>Yeni Proje Ekle</h2>
        <form className="project-form" onSubmit={handleAddProject}>
          <label>
            Proje Ismi
            <input
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </label>

          <label>
            Musteri
            <input
              required
              value={form.client}
              onChange={(e) => setForm((prev) => ({ ...prev, client: e.target.value }))}
            />
          </label>

          <label>
            Baslangic Tarihi
            <input
              type="date"
              required
              value={form.start_date}
              onChange={(e) => setForm((prev) => ({ ...prev, start_date: e.target.value }))}
            />
          </label>

          <label>
            Bitis Tarihi
            <input
              type="date"
              required
              value={form.end_date}
              onChange={(e) => setForm((prev) => ({ ...prev, end_date: e.target.value }))}
            />
          </label>

          <label>
            Durum
            <select
              value={form.status}
              onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
            >
              <option value="beklemede">Beklemede</option>
              <option value="devam">Devam</option>
              <option value="tamamlandi">Tamamlandi</option>
            </select>
          </label>

          <button type="submit" disabled={savingProject}>
            {savingProject ? "Ekleniyor..." : "Projeyi Kaydet"}
          </button>
        </form>
      </section>

      <section className="card">
        <div className="filters">
          <label>
            Durum Filtresi
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="tum">Tumu</option>
              <option value="beklemede">Beklemede</option>
              <option value="devam">Devam</option>
              <option value="tamamlandi">Tamamlandi</option>
            </select>
          </label>

          <label>
            Musteri Filtresi
            <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
              <option value="tum">Tum Musteriler</option>
              {clients.map((client) => (
                <option key={client} value={client}>
                  {client}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && <p className="error">{error}</p>}

        {loadingProjects ? (
          <p>Projeler yukleniyor...</p>
        ) : filteredProjects.length === 0 ? (
          <p>Filtrelere uygun proje yok.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Proje</th>
                  <th>Musteri</th>
                  <th>Baslangic</th>
                  <th>Bitis</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.map((project) => (
                  <tr key={project.id}>
                    <td>{project.name}</td>
                    <td>{project.client}</td>
                    <td>{formatDate(project.start_date)}</td>
                    <td>{formatDate(project.end_date)}</td>
                    <td>
                      <select
                        value={project.status}
                        onChange={(e) => handleStatusChange(project.id, e.target.value)}
                      >
                        {DURUMLAR.map((durum) => (
                          <option key={durum} value={durum}>
                            {durum}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default App;
