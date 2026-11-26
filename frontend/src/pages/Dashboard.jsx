import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { fmtDate, fmtDateTime } from '../format.js';
import { ResultTable } from '../Results.jsx';
import { Brand, Icon, useIndicator } from '../ui.jsx';
import { FhirPanel } from '../FhirPanel.jsx';

// The patient's own record. Layout matches the staff PRS UI:
// nav | profile panel | timeline/lists | detail.
//
// Nothing in this file renders a resource id. Ids arrive in the payload only as
// keys and to link a report to its visit — a patient should never be shown a
// UUID. Visits are labelled by the hospital's own visit number instead.

export function Dashboard() {
  const { session, logout } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true); setError('');
    api.summary(session.token)
      .then(setData)
      .catch((err) => {
        if (err.status === 401) logout();       // session ended — back to login
        else setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [session.token, logout]);
  useEffect(load, [load]);

  return (
    <div className="prs">
      <nav className="prs-nav" aria-label="Main">
        <Brand label="Health Portal" />
        <button className="prs-navitem on" aria-current="page" aria-label="My record">
          <Icon name="user" /><span className="prs-label">My record</span>
        </button>
        <button className="prs-navitem prs-signout" onClick={logout} aria-label="Sign out">
          <Icon name="out" /><span className="prs-label">Sign out</span>
        </button>
        <div className="prs-navfoot prs-label">Read-only<br />This session ends when you close the tab</div>
      </nav>
      {data
        ? <Record data={data} lookup={session.lookup} name={session.patient?.name} error={error} loading={loading} onRefresh={load} />
        : error ? (
          <main className="prs-search"><div className="prs-searchbox">
            <h1>Could not open your record</h1>
            <div className="prs-alert" role="alert">{error}</div>
            <div className="prs-actions">
              <button className="prs-btn" onClick={load} disabled={loading}>{loading ? 'Trying' : 'Try again'}</button>
            </div>
          </div></main>
        ) : <RecordSkeleton />}
    </div>
  );
}

const TABS = [
  { id: 'timeline', label: 'Timeline' },
  { id: 'visit', label: 'Visits' },
  { id: 'report', label: 'Reports' },
  { id: 'document', label: 'Documents' },
];

const visitItem = (e) => ({ kind: 'visit', id: e.id, date: e.date, title: e.type || e.class || 'Visit', sub: e.hospital || 'Unknown facility', status: e.status, raw: e });
const reportItem = (r) => ({ kind: 'report', id: r.id, date: r.date, title: r.code, sub: [r.category, r.hospital].filter(Boolean).join(' · ') || 'Report', status: r.status, raw: r });
const documentItem = (d) => ({ kind: 'document', id: d.id, date: d.date, title: d.title, sub: d.contentType || 'Document', status: null, raw: d });

// Timeline circle icon and label for each kind of item; the colour comes from [data-kind] in styles.css.
const KIND_LOOK = { visit: ['building', 'Visit'], report: ['report', 'Report'], document: ['document', 'Document'] };

function Record({ data, lookup, name, error, loading, onRefresh }) {
  const [tab, setTab] = useState('timeline');
  const [sel, setSel] = useState(null); // { kind, id }
  const tabsRef = useIndicator(tab);

  // Everything the record holds, newest first, for the timeline.
  const items = useMemo(() => [
    ...data.encounters.map(visitItem),
    ...data.reports.map(reportItem),
    ...data.documents.map(documentItem),
  ].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))), [data]);

  const of = (t) => (t === 'timeline' ? items : items.filter((i) => i.kind === t));
  const list = of(tab);
  // Open on the newest item so the detail column is never empty.
  const current = (sel && list.find((i) => i.kind === sel.kind && i.id === sel.id)) || list[0];

  function pick(i) {
    setSel({ kind: i.kind, id: i.id });
    // Stacked layout: the detail sits below the list, so bring it into view.
    if (window.matchMedia('(max-width: 760px)').matches) {
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('prs-detail')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    }
  }

  function onTabKey(e) {
    const i = TABS.findIndex((t) => t.id === tab);
    const n = { ArrowRight: (i + 1) % TABS.length, ArrowLeft: (i + TABS.length - 1) % TABS.length, Home: 0, End: TABS.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault();
    setTab(TABS[n].id);
    tabsRef.current.querySelector(`[data-tab="${TABS[n].id}"]`)?.focus();
  }

  return (
    <>
      <ProfilePanel p={data.profile || { name }} hospitals={data.hospitals} />
      <section className="prs-mid">
        <div className="prs-tabs" role="tablist" aria-label="Record sections" ref={tabsRef} onKeyDown={onTabKey}>
          {TABS.map((t) => (
            <button key={t.id} id={`prs-tab-${t.id}`} data-tab={t.id} data-on={tab === t.id} role="tab" aria-selected={tab === t.id} aria-controls="prs-panel"
              tabIndex={tab === t.id ? 0 : -1} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
              {t.label}<span className="prs-count">{of(t.id).length}</span>
            </button>
          ))}
          <button className="prs-icon" onClick={onRefresh} disabled={loading} title="Refresh record" aria-label="Refresh record">
            <Icon name="refresh" size={16} className={loading ? 'prs-spin' : ''} />
          </button>
        </div>
        {error && <div className="prs-alert" role="alert">{error}</div>}
        <div className={`prs-list ${tab === 'timeline' ? 'prs-timeline' : ''}`} key={tab} id="prs-panel" role="tabpanel" aria-labelledby={`prs-tab-${tab}`} aria-busy={loading}>
          {list.length === 0 && <p className="prs-empty prs-fadein">Nothing recorded.</p>}
          {list.map((i, n) => (
            <Item key={`${i.kind}:${i.id}`} i={i} n={n} on={current === i} timeline={tab === 'timeline'} onClick={() => pick(i)} />
          ))}
        </div>
      </section>
      <Detail key={current ? `${current.kind}:${current.id}` : 'none'} item={current} />
      <FhirPanel resource={data.fhir} trace={{ ...data.trace, lookup }} />
    </>
  );
}

function Item({ i, n, on, timeline, onClick }) {
  return (
    <button className={`prs-item prs-rise ${on ? 'on' : ''}`} style={{ '--i': Math.min(n, 9) }} data-kind={i.kind} aria-current={on ? 'true' : undefined} onClick={onClick}>
      {timeline && <span className="prs-dot"><Icon name={KIND_LOOK[i.kind][0]} size={15} /></span>}
      <div className="prs-item-main">
        <div className="prs-item-title">{i.title}</div>
        <div className="prs-item-sub">{fmtDate(i.date) || 'No date'}{timeline && <span className="prs-kind">{KIND_LOOK[i.kind][1]}</span>}</div>
        <div className="prs-item-sub">{i.sub}</div>
      </div>
      {i.status && <Status value={i.status} />}
    </button>
  );
}

const STATUS_TONE = { finished: 'green', final: 'green', completed: 'green', active: 'green', 'in-progress': 'blue', arrived: 'blue', planned: 'grey', cancelled: 'red', 'entered-in-error': 'red' };
function Status({ value }) {
  return <span className={`prs-status ${STATUS_TONE[value] || 'grey'}`}>{String(value).replace(/-/g, ' ')}</span>;
}

const age = (dob) => {
  const d = new Date(dob);
  return isNaN(d) ? null : Math.floor((Date.now() - d) / 31557600000);
};

function Section({ title, children }) {
  const [on, setOn] = useState(true);
  return (
    <div className="prs-sec">
      <button className="prs-sechead" aria-expanded={on} onClick={() => setOn(!on)}>
        <span className={on ? '' : 'prs-rot'}><Icon name="chevron" size={16} /></span>{title}
      </button>
      <div className="prs-secwrap" data-open={on} inert={on ? undefined : ''}>
        <div className="prs-secclip"><div className="prs-secbody">{children}</div></div>
      </div>
    </div>
  );
}

function Row({ icon, children }) {
  if (!children) return null;
  return <div className="prs-prow"><Icon name={icon} size={16} /><span>{children}</span></div>;
}

function ProfilePanel({ p, hospitals }) {
  const a = age(p.birthDate);
  return (
    <aside className="prs-patient prs-enter">
      <div className="prs-phead">
        <div className="prs-avatar">{(p.name || '?').charAt(0)}</div>
        <div>
          <div className="prs-pname">{p.name || 'Unknown'}</div>
          <div className="prs-psub">{p.birthDate ? fmtDate(p.birthDate) : 'DOB unknown'}</div>
        </div>
      </div>
      <div className="prs-props">
        <Row icon="cal">{p.birthDate ? `${p.birthDate}${a != null ? ` (${a}y)` : ''}` : null}</Row>
        <Row icon="user">{p.gender ? p.gender[0].toUpperCase() + p.gender.slice(1) : null}</Row>
        <Row icon="pin">{p.address}</Row>
        <Row icon="phone">{p.phone}</Row>
        <Row icon="mail">{p.email}</Row>
      </div>
      <Section title="Identifiers">
        <dl className="prs-dl">
          <div><dt>Health ID</dt><dd className="mono">{p.healthId || '—'}</dd></div>
          {p.linkedRecords > 1 && <div><dt>Linked records</dt><dd>{p.linkedRecords}</dd></div>}
        </dl>
      </Section>
      <Section title="Hospitals visited">
        {hospitals.length === 0 && <p className="prs-muted">No facilities on record.</p>}
        {hospitals.map((h) => <div key={h.name} className="prs-fac"><Icon name="building" size={16} />{h.name}</div>)}
      </Section>
    </aside>
  );
}

const Sk = ({ w = '100%', h = 12, r }) => <span className="prs-sk" style={{ width: w, height: h, borderRadius: r }} />;

function RecordSkeleton() {
  return (
    <>
      <aside className="prs-patient" aria-busy="true" aria-label="Loading your record">
        <div className="prs-phead"><Sk w={46} h={46} r="50%" /><div className="prs-sk-col"><Sk w="75%" h={14} /><Sk w="45%" /></div></div>
        <div className="prs-sk-col prs-sk-block"><Sk w="60%" /><Sk w="40%" /><Sk w="80%" /><Sk w="55%" /></div>
      </aside>
      <section className="prs-mid" aria-hidden="true">
        <div className="prs-tabs"><Sk w="80%" h={24} r="12px" /></div>
        <div className="prs-list">{[0, 1, 2, 3].map((n) => (
          <div key={n} className="prs-item"><div className="prs-sk-col"><Sk w="55%" h={14} /><Sk w="30%" /><Sk w="45%" /></div></div>
        ))}</div>
      </section>
      <section className="prs-detail" aria-hidden="true">
        <div className="prs-sk-col"><Sk w="40%" h={20} /><Sk w="30%" /></div>
        <div className="prs-sk-col prs-sk-block"><Sk /><Sk /><Sk w="70%" /></div>
      </section>
    </>
  );
}

// ── Detail ───────────────────────────────────────────────────────────────────

function Detail({ item }) {
  // A report opened from inside a visit; "Back" returns to that visit.
  const [report, setReport] = useState(null);
  if (!item) {
    return (
      <section id="prs-detail" className="prs-detail prs-detail-empty">
        <Icon name="pulse" size={28} />
        <p>Nothing to show yet.</p>
      </section>
    );
  }
  const shown = report ? reportItem(report) : item;
  const x = shown.raw;
  return (
    <section id="prs-detail" className="prs-detail prs-swap" data-kind={shown.kind}>
      {report && <button className="prs-btn ghost prs-back" onClick={() => setReport(null)}>Back to visit</button>}
      <header className="prs-dhead">
        <div>
          <h2>{shown.title}</h2>
          <p className="prs-muted">{shown.sub}{shown.date ? ` · ${fmtDate(shown.date)}` : ''}</p>
        </div>
        {shown.status && <Status value={shown.status} />}
      </header>
      {shown.kind === 'visit' && <VisitDetail e={x} onOpen={setReport} />}
      {shown.kind === 'report' && (
        <>
          <dl className="prs-dl prs-dl-wide">
            <div><dt>Issued</dt><dd>{fmtDateTime(x.issued) || fmtDate(x.date) || '—'}</dd></div>
            {x.conclusion && <div><dt>Conclusion</dt><dd>{x.conclusion}</dd></div>}
          </dl>
          <h3>Results</h3>
          <ResultTable results={x.results} />
        </>
      )}
      {shown.kind === 'document' && (
        <>
          <dl className="prs-dl prs-dl-wide">
            <div><dt>Type</dt><dd>{x.contentType || '—'}</dd></div>
            <div><dt>Date</dt><dd>{fmtDate(x.date) || '—'}</dd></div>
          </dl>
          {x.url
            ? <a className="prs-btn prs-link" href={x.url} target="_blank" rel="noreferrer">Open document</a>
            : <p className="prs-muted">This document is not available to open.</p>}
        </>
      )}
    </section>
  );
}

function VisitDetail({ e, onOpen }) {
  const reports = e.reports || [];
  return (
    <>
      <dl className="prs-dl prs-dl-wide">
        {e.visitNumber && <div><dt>Visit no.</dt><dd className="mono">{e.visitNumber}</dd></div>}
        <div><dt>Facility</dt><dd>{e.hospital || 'Unknown facility'}</dd></div>
        <div><dt>Started</dt><dd>{fmtDateTime(e.start) || '—'}</dd></div>
        {e.end && <div><dt>Ended</dt><dd>{fmtDateTime(e.end)}</dd></div>}
        {e.class && <div><dt>Class</dt><dd>{e.class}</dd></div>}
        {e.reason && <div><dt>Reason</dt><dd>{e.reason}</dd></div>}
      </dl>
      <h3>Reports from this visit</h3>
      {reports.length === 0 && <p className="prs-muted">No lab reports for this visit.</p>}
      {/* Listed, not expanded: results appear once the patient opens a report. */}
      {reports.map((r, n) => <Item key={r.id} i={reportItem(r)} n={n} onClick={() => onOpen(r)} />)}
    </>
  );
}
