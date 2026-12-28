export type Ticket = { id: string; subject: string; customer: string; email: string; message: string; category: string; priority: 'Urgent' | 'High' | 'Normal' | 'Low'; status: 'Needs review' | 'Open' | 'Resolved'; assignedTo: string | null; createdAt: string; aiDraft: string };
export type Agent = { id: string; name: string; email: string; role: 'admin' | 'agent'; createdAt: string };
