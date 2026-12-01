const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

// Static files: pehle public folder, phir root (dono chalenge)
const publicDir = path.join(__dirname, "public");
const rootDir = __dirname;
const hasPublic = fs.existsSync(path.join(publicDir, "index.html"));
const staticDir = hasPublic ? publicDir : rootDir;

app.use(express.static(staticDir));
app.get("/", (req, res) => res.sendFile(path.join(staticDir, "index.html")));

/* ---------------- MATCHING ---------------- */
const waiting = new Set(); // jo match ke liye free hain
const busy = new Set();    // jo already kisi se judey hain
const lastMsgAt = new Map(); // chat spam rokne ke liye

function pickPartner(socketId) {
  for (const id of waiting) {
    waiting.delete(id);
    if (id !== socketId && io.sockets.sockets.has(id)) return id;
  }
  return null;
}

io.on("connection", (socket) => {
  socket.partner = null;

  socket.on("find", () => {
    if (busy.has(socket.id)) return;
    const partner = pickPartner(socket.id);
    if (partner) {
      busy.add(socket.id);
      busy.add(partner);
      socket.partner = partner;
      io.sockets.sockets.get(partner).partner = socket.id;
      io.to(partner).emit("matched", { role: "callee" });
      socket.emit("matched", { role: "caller" });
    } else {
      waiting.add(socket.id);
      socket.emit("waiting");
    }
  });

  // WebRTC signaling relay
  const relay = (event) =>
    socket.on(event, (data) => {
      if (socket.partner) io.to(socket.partner).emit(event, data);
    });
  relay("offer");
  relay("answer");
  relay("ice");

  // Text chat: 300 characters tak, 400ms spam limit
  socket.on("chat", (raw) => {
    if (!socket.partner) return;
    const text = String(raw || "").trim().slice(0, 300);
    if (!text) return;
    const now = Date.now();
    if (now - (lastMsgAt.get(socket.id) || 0) < 400) return;
    lastMsgAt.set(socket.id, now);
    io.to(socket.partner).emit("chat", { text });
  });

  function endPair() {
    const p = socket.partner;
    busy.delete(socket.id);
    waiting.delete(socket.id);
    socket.partner = null;
    if (p) {
      busy.delete(p);
      const ps = io.sockets.sockets.get(p);
      if (ps) ps.partner = null;
      io.to(p).emit("peer-left");
    }
  }

  socket.on("next", endPair);
  socket.on("disconnect", () => {
    endPair();
    lastMsgAt.delete(socket.id);
  });
});

/* ---------------- START ---------------- */
const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () =>
  console.log(`Running on port ${PORT}`)
);const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static(path.join(__dirname, "public")));

const waiting = new Set(); // jo abhi call ke liye free hain
const busy = new Set();    // jo already call me hain

function pickPartner(socketId) {
  for (const id of waiting) {
    if (id !== socketId && io.sockets.sockets.has(id)) {
      waiting.delete(id);
      return id;
    }
    waiting.delete(id);
  }
  return null;
}

io.on("connection", (socket) => {
  socket.on("find", () => {
    if (busy.has(socket.id)) return;
    const partner = pickPartner(socket.id);
    if (partner) {
      busy.add(socket.id);
      busy.add(partner);
      socket.partner = partner;
      io.sockets.sockets.get(partner).partner = socket.id;
      io.to(partner).emit("matched", { role: "callee" });
      socket.emit("matched", { role: "caller" });
    } else {
      waiting.add(socket.id);
      socket.emit("waiting");
    }
  });

  const relay = (event) =>
    socket.on(event, (data) => {
      if (socket.partner) io.to(socket.partner).emit(event, data);
    });
  relay("offer");
  relay("answer");
  relay("ice");

  function endPair() {
    const p = socket.partner;
    busy.delete(socket.id);
    waiting.delete(socket.id);
    socket.partner = null;
    if (p) {
      busy.delete(p);
      const ps = io.sockets.sockets.get(p);
      if (ps) ps.partner = null;
      io.to(p).emit("peer-left");
    }
  }

  socket.on("next", endPair);
  socket.on("disconnect", endPair);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () =>
  console.log(`Running on http://localhost:${PORT}`)
);
