import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDown, ArrowUpRight, Bell, Check, ChevronDown, CircleHelp, Clock3, Inbox, LifeBuoy, Plus, Search, Send, Settings2, ShieldCheck, Sparkles, X } from 'lucide-react';

type Ticket = { id: string; subject: string; customer: string; email: string; message: string; category: string; priority: 'Urgent'|'High'|'Normal'|'Low'; status: 'Needs review'|'Open'|'Resolved'; assignedTo: string|null; createdAt: string; aiDraft: string };
type Agent = { id: string; name: string; email: string; role: 'admin'|'agent'; createdAt: string };
const tabs = ['All tickets', 'Needs review', 'Open', 'Resolved'] as const;
const initial: Ticket[] = [
  { id: 'SUP-1048', subject: 'Unable to access my account', customer: 'Jordan Lee', email: 'jordan.lee@example.com', message: 'I reset my password twice but still cannot sign in. I need access before my team meeting this afternoon.', category: 'Account access', priority: 'High', status: 'Needs review', assignedTo: 'Megha John', createdAt: new Date(Date.now()-12*60000).toISOString(), aiDraft: 'Hi Jordan, I’m sorry you’re having trouble signing in. I can help check your account access. Could you confirm whether you see an error message after entering your new password? We’ll prioritize this so you can get back in before your meeting.' },
  { id: 'SUP-1047', subject: 'Charged twice for this month', customer: 'Avery Patel', email: 'avery.patel@example.com', message: 'My card shows two charges for the monthly plan. Can someone check whether one can be refunded?', category: 'Billing', priority: 'Normal', status: 'Open', assignedTo: 'Megha John', createdAt: new Date(Date.now()-53*60000).toISOString(), aiDraft: 'Hi Avery, thanks for flagging this. I’m sorry for the confusion. We’ll review the two transactions and confirm whether a duplicate charge occurred. If it did, we’ll help arrange the appropriate correction.' },
  { id: 'SUP-1046', subject: 'Where can I update notification settings?', customer: 'Morgan Chen', email: 'morgan.chen@example.com', message: 'I would like to receive fewer email notifications. Where do I change this?', category: 'Product question', priority: 'Low', status: 'Resolved', assignedTo: 'Megha John', createdAt: new Date(Date.now()-3*3600000).toISOString(), aiDraft: 'Hi Morgan, you can update email notifications in Settings under Notifications. Let us know if you need help finding the controls.' },
  { id: 'SUP-1045', subject: 'Export is failing for large reports', customer: 'Sam Rivera', email: 'sam.rivera@example.com', message: 'The report export fails every time I try a date range longer than three months. Smaller ranges work.', category: 'Technical issue', priority: 'High', status: 'Needs review', assignedTo: 'Megha John', createdAt: new Date(Date.now()-5*3600000).toISOString(), aiDraft: 'Hi Sam, thanks for sharing the details. I’m sorry the export is failing for larger date ranges. We’ll investigate and follow up. For now, could you share the approximate report size and any error text you see?' },
  { id: 'SUP-1044', subject: 'Request to change account email', customer: 'Taylor Brooks', email: 'taylor.brooks@example.com', message: 'I changed jobs and need to update the email address on my account.', category: 'Account access', priority: 'Normal', status: 'Open', assignedTo: 'Megha John', createdAt: new Date(Date.now()-24*3600000).toISOString(), aiDraft: 'Hi Taylor, we can help update the email on your account. For security, please use the account settings page or complete the verification steps our support team provides.' },
];

const initialName = (name: string) => name.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase();
function ago(date: string) { const mins = Math.max(0, Math.floor((Date.now()-new Date(date).getTime())/60000)); return mins < 1 ? 'just now' : mins < 60 ? `${mins}m ago` : mins < 1440 ? `${Math.floor(mins/60)}h ago` : `${Math.floor(mins/1440)}d ago`; }

export default function App() {
  const [tickets, setTickets] = useState<Ticket[]>(initial);
  const [user, setUser] = useState<Agent|null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [authError, setAuthError] = useState('');
  const [activePage, setActivePage] = useState<'inbox'|'analytics'|'customers'|'team'>('inbox');
  const [activeTab, setActiveTab] = useState<string>('All tickets');
  const [activeView, setActiveView] = useState<'all'|'priority'|'billing'|'assigned'>('all');
  const [active, setActive] = useState<string>('SUP-1048');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [toast, setToast] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [addingAgent, setAddingAgent] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => { const ticket = tickets.find(t => t.id === active); setDraft(ticket?.aiDraft ?? ''); }, [active, tickets]);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/status').then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Could not connect to SupportFlow.');
      if (!cancelled) { setSetupRequired(data.setupRequired); setUser(data.user); }
    }).catch(error => { if (!cancelled) setAuthError(error instanceof Error ? error.message : 'Could not connect to SupportFlow.'); }).finally(() => { if (!cancelled) setAuthLoading(false); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([fetch('/api/tickets'), fetch('/api/agents')]).then(async ([ticketResponse, agentResponse]) => {
      if (!ticketResponse.ok || !agentResponse.ok) throw new Error('Could not load workspace data. Check the API and database migrations.');
      const [rows, agentRows] = await Promise.all([ticketResponse.json() as Promise<Ticket[]>, agentResponse.json() as Promise<Agent[]>]);
      if (!cancelled) { setTickets(rows); setActive(rows[0]?.id ?? ''); setAgents(agentRows); }
    }).catch(error => { if (!cancelled) notify(error instanceof Error ? error.message : 'Could not load workspace data.'); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user]);
  const visible = useMemo(() => tickets.filter(t => (activeTab === 'All tickets' || t.status === activeTab) && (activeView !== 'priority' || (t.status !== 'Resolved' && (t.priority === 'Urgent' || t.priority === 'High'))) && (activeView !== 'billing' || t.category === 'Billing') && (activeView !== 'assigned' || t.assignedTo === user?.name) && (!categoryFilter || t.category === categoryFilter) && (!priorityFilter || t.priority === priorityFilter) && `${t.subject} ${t.customer} ${t.id} ${t.category}`.toLowerCase().includes(query.toLowerCase())), [tickets, activeTab, activeView, categoryFilter, priorityFilter, query, user]);
  useEffect(() => {
    if (visible.length > 0 && !visible.some(ticket => ticket.id === active)) setActive(visible[0].id);
  }, [visible, active]);
  const selected = visible.find(t => t.id === active) ?? visible[0];
  const customerRows = useMemo(() => {
    const grouped = new Map<string, { name: string; email: string; total: number; open: number; lastActivity: string }>();
    for (const ticket of tickets) {
      const row = grouped.get(ticket.email) ?? { name: ticket.customer, email: ticket.email, total: 0, open: 0, lastActivity: ticket.createdAt };
      row.total += 1;
      if (ticket.status !== 'Resolved') row.open += 1;
      if (ticket.createdAt > row.lastActivity) row.lastActivity = ticket.createdAt;
      grouped.set(ticket.email, row);
    }
    return [...grouped.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }, [tickets]);
  const categoryStats = useMemo(() => [...new Set(tickets.map(ticket=>ticket.category))].sort().map(category=>({category,count:tickets.filter(ticket=>ticket.category===category).length})), [tickets]);
  const statusStats = useMemo(() => ['Needs review','Open','Resolved'].map(status=>({status,count:tickets.filter(ticket=>ticket.status===status).length})), [tickets]);
  const update = async (patch: Partial<Ticket>) => {
    if (!selected) return;
    const previous = selected;
    setTickets(prev => prev.map(t => t.id === previous.id ? {...t, ...patch} : t));
    try {
      const response = await fetch(`/api/tickets/${previous.id}`, { method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify(patch) });
      if (!response.ok) throw new Error('Update failed');
      const saved = await response.json() as Ticket;
      setTickets(prev => prev.map(t => t.id === saved.id ? saved : t));
      return true;
    } catch {
      setTickets(prev => prev.map(t => t.id === previous.id ? previous : t));
      notify('Could not save this change. Check the API and database.');
      return false;
    }
  };
  const notify = (text: string) => { setToast(text); window.setTimeout(()=>setToast(''), 2600); };
  const sendReply = async () => {
    setSending(true);
    const saved = await update({status:'Resolved', aiDraft:draft});
    setSending(false);
    if (saved) notify('Ticket marked resolved. No customer email was sent.');
  };
  const createTicket = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creating) return;
    setCreating(true);
    const form = new FormData(event.currentTarget); const payload = Object.fromEntries(form.entries());
    try { const response = await fetch('/api/tickets', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); if (!response.ok) throw new Error('API unavailable'); const ticket = await response.json() as Ticket; setTickets(p=>[ticket,...p]); setActive(ticket.id); setActiveTab('All tickets'); }
    catch { setCreating(false); notify('Ticket was not saved. Check that the API and database are running, then try again.'); return; }
    setCreating(false); setShowNew(false); notify('Ticket created — AI triage is ready for review');
  };

  const authenticate = (agent: Agent) => { setUser(agent); setAuthError(''); setLoading(true); setActivePage('inbox'); };
  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(()=>undefined);
    setUser(null); setTickets([]); setAgents([]); setActivePage('inbox'); setSetupRequired(false); setLoading(true);
  };
  const addAgent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (addingAgent) return;
    const formElement = event.currentTarget;
    setAddingAgent(true);
    const payload = Object.fromEntries(new FormData(formElement).entries());
    try {
      const response = await fetch('/api/agents', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Could not add this agent.');
      setAgents(previous => [...previous, data as Agent].sort((a,b)=>a.name.localeCompare(b.name)));
      formElement.reset();
      notify('Agent account created. They can sign in with this email and password.');
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not add this agent.'); }
    finally { setAddingAgent(false); }
  };

  if (authLoading) return <AuthScreen setupRequired={false} loading error="Connecting to the workspace…" onAuthenticated={authenticate}/>;
  if (!user) return <AuthScreen setupRequired={setupRequired} error={authError} onAuthenticated={authenticate}/>;

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#"><span className="brand-icon"><LifeBuoy size={19}/></span><span>support<span className="brand-light">flow</span><i>AI</i></span></a>
      <div className="workspace"><div className="workspace-icon">S</div><div><b>Studio North</b><small>Customer support</small></div><ChevronDown size={15}/></div>
      <div className="nav-label">WORKSPACE</div>
      <nav><button className={`nav-item ${activePage==='inbox'?'selected':''}`} onClick={()=>{setActivePage('inbox');setActiveView('all');setActiveTab('All tickets');setCategoryFilter('');setPriorityFilter('');setQuery('');}}><Inbox size={17}/><span>Inbox</span><b className="nav-count">{tickets.filter(t=>t.status==='Needs review').length}</b></button><button className={`nav-item ${activePage==='analytics'?'selected':''}`} onClick={()=>setActivePage('analytics')}><Activity size={17}/><span>Analytics</span></button><button className={`nav-item ${activePage==='customers'?'selected':''}`} onClick={()=>setActivePage('customers')}><UsersIcon/><span>Customers</span></button>{user.role==='admin'&&<button className={`nav-item ${activePage==='team'?'selected':''}`} onClick={()=>setActivePage('team')}><UsersIcon/><span>Team</span></button>}</nav>
      <div className="nav-label team-label">YOUR VIEWS <button onClick={()=>notify('Custom view creation is not part of this demo yet')}><Plus size={14}/></button></div>
      <button className={`view-item ${activeView==='priority'?'selected':''}`} onClick={()=>{setActivePage('inbox');setActiveView('priority');setActiveTab('All tickets');setCategoryFilter('');setPriorityFilter('');setQuery('');}}><span className="view-dot purple"/>Priority queue</button><button className={`view-item ${activeView==='billing'?'selected':''}`} onClick={()=>{setActivePage('inbox');setActiveView('billing');setActiveTab('All tickets');setCategoryFilter('');setPriorityFilter('');setQuery('');}}><span className="view-dot orange"/>Billing questions</button><button className={`view-item ${activeView==='assigned'?'selected':''}`} onClick={()=>{setActivePage('inbox');setActiveView('assigned');setActiveTab('All tickets');setCategoryFilter('');setPriorityFilter('');setQuery('');}}><span className="view-dot blue"/>Assigned to me</button>
      <div className="sidebar-spacer"/><button className="nav-item" onClick={()=>user.role==='admin'?setActivePage('team'):notify('Ask a workspace admin to manage agents.')}><Settings2 size={17}/><span>Team settings</span></button><div className="profile"><div className="avatar me">{initialName(user.name)}</div><div><b>{user.name}</b><small>{user.role==='admin'?'Workspace admin':'Support agent'}</small></div><button aria-label="Sign out" title="Sign out" onClick={logout}><X size={14}/></button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="crumb">Workspace <span>/</span> <b>{activePage==='inbox'?'Inbox':activePage==='analytics'?'Analytics':activePage==='team'?'Team':'Customers'}</b></div><div className="top-actions"><button className="icon-button" aria-label="Help" onClick={()=>notify('Help center')}><CircleHelp size={18}/></button><button className="icon-button bell" aria-label="Notifications" onClick={()=>notify('You’re all caught up')}><Bell size={18}/><em/></button><div className="avatar me small">{initialName(user.name)}</div></div></header>
      <div className="page-content"><div className="title-row"><div><div className="eyebrow"><span className="live-dot"/> {new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'}).format(new Date()).toUpperCase()}</div><h1>{activePage==='inbox'?`Good morning, ${user.name}`:activePage==='analytics'?'Analytics':activePage==='team'?'Workspace team':'Customers'} <span>✳</span></h1><p>{activePage==='inbox'?'Here’s what’s happening with your support queue today.':activePage==='analytics'?'A live overview of tickets saved in this workspace.':activePage==='team'?'Manage agents and ticket assignment options.':'People who have contacted your support team.'}</p></div>{activePage==='inbox'&&<button className="primary-btn" onClick={()=>setShowNew(true)}><Plus size={17}/> New ticket</button>}</div>
        {activePage==='inbox' ? <>
        <section className="metrics"><Metric icon={<Inbox size={16}/>} label="Open tickets" value={String(tickets.filter(t=>t.status!=='Resolved').length)} trend="Needs attention" color="lavender"/><Metric icon={<Sparkles size={16}/>} label="Needs review" value={String(tickets.filter(t=>t.status==='Needs review').length)} trend="Review AI suggestions" color="mint"/><Metric icon={<Check size={16}/>} label="Resolved tickets" value={String(tickets.filter(t=>t.status==='Resolved').length)} trend="In this inbox" color="peach"/><Metric icon={<Activity size={16}/>} label="Categories in use" value={String(new Set(tickets.map(t=>t.category)).size)} trend="Across current tickets" color="sky"/></section>
        <section className="inbox-card"><div className="inbox-header"><div><h2>Inbox <span className="total-pill">{tickets.length}</span></h2><p>Manage and respond to customer conversations.</p></div><div className="filter-wrap"><button className="filter-btn" aria-expanded={filterOpen} onClick={()=>setFilterOpen(open=>!open)}><Settings2 size={15}/> Filter{(categoryFilter||priorityFilter)&&<span className="filter-dot"/>}</button>{filterOpen&&<div className="filter-popover"><label>Category<select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="">All categories</option><option>Account access</option><option>Billing</option><option>Technical issue</option><option>Product question</option></select></label><label>Priority<select value={priorityFilter} onChange={e=>setPriorityFilter(e.target.value)}><option value="">All priorities</option><option>Urgent</option><option>High</option><option>Normal</option><option>Low</option></select></label><button className="clear-filter" onClick={()=>{setCategoryFilter('');setPriorityFilter('');}}>Clear filters</button></div>}</div></div>
          <div className="tabs-row">{tabs.map(t=><button key={t} className={`tab ${activeTab===t?'active':''}`} onClick={()=>setActiveTab(t)}>{t}{t==='Needs review'&&<span className="tab-dot"/>}</button>)}<div className="searchbox"><Search size={15}/><input aria-label="Search tickets" placeholder="Search tickets..." value={query} onChange={e=>setQuery(e.target.value)}/><kbd>⌘ K</kbd></div></div>
          <div className="ticket-layout"><div className="ticket-list">{visible.map(t=><button key={t.id} className={`ticket-row ${selected?.id===t.id?'active':''}`} onClick={()=>setActive(t.id)}><div className="ticket-top"><div className={`avatar ${t.customer==='Jordan Lee'?'lav':'mint-bg'}`}>{initialName(t.customer)}</div><span className="customer-name">{t.customer}</span><span className="time">{ago(t.createdAt)}</span></div><div className="ticket-subject">{t.subject}</div><div className="ticket-bottom"><Priority value={t.priority}/><span className="category">{t.category}</span>{t.status==='Needs review'&&<span className="review-tag"><Sparkles size={11}/> AI review</span>}</div></button>)}{visible.length===0&&<div className="empty">No matching tickets found.</div>}</div>
            {selected ? <div className="ticket-detail"><div className="detail-header"><div className="ticket-ref">{selected.id} <span>·</span> <span className={`status-text ${selected.status==='Resolved'?'done':''}`}>{selected.status}</span></div><button className="more-button" onClick={()=>notify('More ticket actions')}><span>···</span></button></div><h3>{selected.subject}</h3><div className="customer-line"><div className={`avatar ${selected.customer==='Jordan Lee'?'lav':'mint-bg'} mini`}>{initialName(selected.customer)}</div><b>{selected.customer}</b><span>&lt;{selected.email}&gt;</span><span className="detail-date">{ago(selected.createdAt)}</span></div><div className="assigned-row"><span>Assigned to</span><select aria-label="Assign ticket" value={selected.assignedTo ?? 'Unassigned'} onChange={e=>void update({assignedTo:e.target.value==='Unassigned'?null:e.target.value})}><option value="Unassigned">Unassigned</option>{agents.map(agent=><option key={agent.id} value={agent.name}>{agent.name}{agent.id===user.id?' (you)':''}</option>)}</select></div><div className="message-box"><div className="message-label">CUSTOMER MESSAGE</div><p>{selected.message}</p></div><div className="ai-callout"><div className="ai-title"><div className="sparkle-icon"><Sparkles size={14}/></div><div><b>AI suggested reply</b><small>Generated from the ticket context</small></div><span className="review-required"><ShieldCheck size={12}/> Review required</span></div><textarea value={draft} onChange={e=>setDraft(e.target.value)} aria-label="Edit suggested reply"/><div className="ai-foot"><span><Check size={12}/> Editable before sending</span><button onClick={()=>{setDraft(selected.aiDraft);notify('Suggestion restored')}}><ArrowDown size={13}/> Restore suggestion</button></div></div><div className="reply-actions"><button className="secondary-btn" onClick={async ()=>{const saved = await update({status:'Open',aiDraft:draft}); if (saved) notify('Saved as open');}}>Save as open</button><button className="send-btn" onClick={sendReply} disabled={sending}><Send size={14}/>{sending?'Saving…':'Mark resolved'}<ArrowUpRight size={13}/></button></div></div> : <div className="ticket-detail empty-detail">{loading ? 'Loading saved tickets…' : 'Select a ticket to view its conversation.'}</div>}</div>
        </section><footer className="footer"><span><span className="footer-status"/> All systems operational</span><span>SupportFlow AI <b>·</b> Built for thoughtful support</span></footer>
        </> : activePage==='analytics' ? <>
          <section className="metrics"><Metric icon={<Inbox size={16}/>} label="Total tickets" value={String(tickets.length)} trend="Saved in this workspace" color="lavender"/><Metric icon={<Sparkles size={16}/>} label="Needs review" value={String(tickets.filter(t=>t.status==='Needs review').length)} trend="AI suggestions awaiting review" color="mint"/><Metric icon={<Activity size={16}/>} label="Open tickets" value={String(tickets.filter(t=>t.status==='Open').length)} trend="In progress" color="sky"/><Metric icon={<Check size={16}/>} label="Resolved" value={String(tickets.filter(t=>t.status==='Resolved').length)} trend="Marked resolved" color="peach"/></section>
          <section className="report-grid"><div className="report-card"><h2>Tickets by status</h2><p>Current state of saved support tickets.</p>{statusStats.map(item=><div className="report-row" key={item.status}><span>{item.status}</span><b>{item.count}</b><div className="report-track"><i style={{width:`${tickets.length ? Math.max(8,item.count/tickets.length*100) : 0}%`}}/></div></div>)}</div><div className="report-card"><h2>Tickets by category</h2><p>Categories assigned during ticket triage.</p>{categoryStats.length ? categoryStats.map(item=><div className="report-row" key={item.category}><span>{item.category}</span><b>{item.count}</b><div className="report-track"><i style={{width:`${tickets.length ? Math.max(8,item.count/tickets.length*100) : 0}%`}}/></div></div>) : <div className="empty">No ticket categories yet.</div>}</div></section>
        </> : activePage==='team' ? <section className="team-grid"><div className="team-card"><div className="team-card-head"><div><h2>Workspace agents</h2><p>Each agent signs in with their own email and password.</p></div><span className="total-pill">{agents.length} members</span></div><div className="agent-list">{agents.map(agent=><div className="agent-row" key={agent.id}><div className="avatar mint-bg">{initialName(agent.name)}</div><div className="agent-info"><b>{agent.name}{agent.id===user.id?' (you)':''}</b><small>{agent.email}</small></div><span className={`role-chip ${agent.role}`}>{agent.role==='admin'?'Admin':'Agent'}</span></div>)}</div></div><form className="team-card add-agent-form" onSubmit={addAgent}><h2>Add an agent</h2><p>Create a sign-in account and add them to ticket assignment.</p><label>Full name<input name="name" required minLength={2} maxLength={100} placeholder="Alex Morgan" disabled={addingAgent}/></label><label>Email address<input name="email" type="email" required placeholder="alex@company.com" disabled={addingAgent}/></label><label>Temporary password<input name="password" type="password" minLength={10} required placeholder="At least 10 characters" disabled={addingAgent}/></label><button className="send-btn" disabled={addingAgent}><Plus size={14}/>{addingAgent?'Creating account…':'Create agent account'}</button><small>Share the temporary password privately. The agent can use it to sign in.</small></form></section> : <section className="customers-card"><div className="customers-head"><div><h2>Customer directory</h2><p>{customerRows.length} customers from saved tickets</p></div><span className="total-pill">{customerRows.length} total</span></div>{customerRows.length ? <div className="customer-table-wrap"><table className="customer-table"><thead><tr><th>Customer</th><th>Tickets</th><th>Open</th><th>Latest activity</th><th/></tr></thead><tbody>{customerRows.map(row=><tr key={row.email}><td><div className="customer-cell"><div className="avatar mint-bg">{initialName(row.name)}</div><div><b>{row.name}</b><small>{row.email}</small></div></div></td><td>{row.total}</td><td>{row.open}</td><td>{ago(row.lastActivity)}</td><td><button className="customer-open" onClick={()=>{setActivePage('inbox');setActiveView('all');setActiveTab('All tickets');setCategoryFilter('');setPriorityFilter('');setQuery(row.name);}}>View tickets <ArrowUpRight size={13}/></button></td></tr>)}</tbody></table></div> : <div className="empty">Customers appear here after tickets are saved.</div>}</section>}
      </div>
    </main>
    {showNew&&<div className="modal-backdrop" onClick={()=>{if(!creating)setShowNew(false)}}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={createTicket}><div className="modal-head"><div><span className="modal-kicker">INBOX</span><h2>Create a ticket</h2></div><button type="button" className="icon-button" onClick={()=>{if(!creating)setShowNew(false)}} aria-label="Close" disabled={creating}><X size={18}/></button></div><label>Subject<input name="subject" required minLength={5} placeholder="What does the customer need help with?" disabled={creating}/></label><div className="two-fields"><label>Customer name<input name="customer" required placeholder="Alex Morgan" disabled={creating}/></label><label>Email address<input name="email" type="email" required placeholder="alex@example.com" disabled={creating}/></label></div><label>Message<textarea name="message" required minLength={10} placeholder="Describe the issue or question..." disabled={creating}/></label><p className="modal-hint"><Sparkles size={14}/> AI will suggest a category, priority, and reply for your review.</p><div className="modal-actions"><button type="button" className="secondary-btn" onClick={()=>{if(!creating)setShowNew(false)}} disabled={creating}>Cancel</button><button className="send-btn" disabled={creating}><Plus size={15}/>{creating?'Creating…':'Create ticket'}</button></div></form></div>}
    {toast&&<div className="toast"><Check size={16}/>{toast}</div>}
  </div>;
}
function Metric({icon,label,value,trend,color}:{icon:React.ReactNode;label:string;value:string;trend:string;color:string}) { return <div className="metric"><div className="metric-top"><span>{label}</span><span className={`metric-icon ${color}`}>{icon}</span></div><strong>{value}</strong><small>{trend}</small></div>; }
function Priority({value}:{value:Ticket['priority']}) { return <span className={`priority ${value.toLowerCase()}`}><i/>{value}</span>; }
function UsersIcon(){return <span className="users-icon">◎</span>}

function AuthScreen({setupRequired, loading = false, error = '', onAuthenticated}:{setupRequired:boolean;loading?:boolean;error?:string;onAuthenticated:(agent:Agent)=>void}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(error);
  useEffect(()=>setMessage(error),[error]);
  const submit = async (event:React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || loading) return;
    setBusy(true); setMessage('');
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const response = await fetch(setupRequired?'/api/auth/setup':'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Sign-in failed.');
      onAuthenticated(data.user as Agent);
    } catch (caught) { setMessage(caught instanceof Error?caught.message:'Could not sign in.'); }
    finally { setBusy(false); }
  };
  return <main className="auth-shell"><form className="auth-card" onSubmit={submit}><a className="brand auth-brand" href="#"><span className="brand-icon"><LifeBuoy size={19}/></span><span>support<span className="brand-light">flow</span><i>AI</i></span></a><div className="auth-eyebrow">WORKSPACE ACCESS</div><h1>{loading?'Connecting…':setupRequired?'Set up your workspace':'Welcome back'}</h1><p>{loading?'Checking your workspace sign-in settings.':setupRequired?'Create the workspace owner account. You can add agents after signing in.':'Sign in with the account your workspace admin created for you.'}</p>{!loading&&<>{setupRequired&&<label>Your name<input name="name" autoComplete="name" required minLength={2} maxLength={100} placeholder="Megha John"/></label>}<label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@company.com"/></label><label>Password<input name="password" type="password" autoComplete={setupRequired?'new-password':'current-password'} required minLength={setupRequired?10:1} placeholder={setupRequired?'At least 10 characters':'Your password'}/></label>{message&&<div className="auth-error" role="alert">{message}</div>}<button className="send-btn auth-submit" disabled={busy}>{busy?(setupRequired?'Creating account…':'Signing in…'):(setupRequired?'Create owner account':'Sign in')}</button>{setupRequired&&<small className="auth-note">Use a password with at least 10 characters. This workspace setup can only be completed once.</small>}</>}</form></main>;
}
