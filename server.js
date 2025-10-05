// Run: npm i express body-parser
const express = require("express");
const bodyParser = require("body-parser");
const app = express();
app.use(bodyParser.json());
app.use(express.static("public"));

// ------------------ In-memory DB ------------------
let tickets = [];
let comments = [];
let ticketId = 1;

// ------------------ APIs ------------------

// Create ticket
app.post("/api/tickets", (req, res) => {
  const { title, description, sla_minutes = 60, role = "user" } = req.body;
  const t = {
    id: ticketId++,
    title,
    description,
    status: "open",
    created_at: Date.now(),
    sla_minutes,
    role,
    version: 1,          // for optimistic locking
    history: [`Ticket created by ${role}`]
  };
  tickets.push(t);
  res.json(t);
});

// List tickets with search & pagination
app.get("/api/tickets", (req, res) => {
  let { search = "", limit = 10, offset = 0 } = req.query;
  limit = parseInt(limit);
  offset = parseInt(offset);
  const now = Date.now();

  let result = tickets.map(t => ({
    ...t,
    breached: now > t.created_at + t.sla_minutes * 60000 && t.status !== "closed"
  }));

  if (search) {
    search = search.toLowerCase();
    result = result.filter(t =>
      t.title.toLowerCase().includes(search) ||
      t.description.toLowerCase().includes(search) ||
      comments.some(c => c.tid === t.id && c.text.toLowerCase().includes(search))
    );
  }

  const paginated = result.slice(offset, offset + limit);
  res.json({ total: result.length, tickets: paginated });
});

// Get ticket by ID + comments
app.get("/api/tickets/:id", (req, res) => {
  const t = tickets.find(x => x.id == req.params.id);
  if (!t) return res.status(404).json({ error: "Ticket not found" });

  const t_comments = comments.filter(c => c.tid === t.id);
  const now = Date.now();
  res.json({
    ...t,
    breached: now > t.created_at + t.sla_minutes * 60000 && t.status !== "closed",
    comments: t_comments
  });
});

// Add comment
app.post("/api/tickets/:id/comments", (req, res) => {
  const tid = +req.params.id;
  const t = tickets.find(x => x.id === tid);
  if (!t) return res.status(404).json({ error: "Ticket not found" });

  const { text, role = "user" } = req.body;
  const c = { tid, text, created_at: Date.now(), role };
  comments.push(c);
  t.history.push(`Comment added by ${role}: ${text}`);
  res.json(c);
});

// Update ticket status (PATCH) with optimistic locking
app.patch("/api/tickets/:id", (req, res) => {
  const t = tickets.find(x => x.id == req.params.id);
  if (!t) return res.status(404).json({ error: "Ticket not found" });

  const { status, version, role = "user" } = req.body;
  if (version != t.version) return res.status(409).json({ error: "Stale PATCH - version mismatch" });

  if (status) t.status = status;
  t.version++;
  t.history.push(`Status updated to ${status} by ${role}`);
  res.json(t);
});

// ---------------------------------------------
app.listen(4000, () => console.log("HelpDesk running at http://localhost:4000"));
