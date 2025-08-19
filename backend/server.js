require("dotenv").config(); // npm install dotenv
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const sqlite3 = require("sqlite3").verbose();
const nodemailer = require("nodemailer"); // Disabled in test mode

const app = express();
app.use(cors());
app.use(bodyParser.json());

const db = new sqlite3.Database("./reservations.db");

// --- Nodemailer setup (DISABLED) ---
 const transporter = nodemailer.createTransport({
   host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
   secure: false, // true if using 465
  auth: {
   user: process.env.SMTP_USER,
  pass: process.env.SMTP_PASS
  }
 });

// --- Create tables if they don’t already exist ---
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS inventory (
    id TEXT PRIMARY KEY,
    parkId TEXT NOT NULL,
    dateYMD TEXT NOT NULL,
    slotId TEXT NOT NULL,
    capacity INTEGER NOT NULL,
    reserved INTEGER NOT NULL
  )`);
  // Inventory table tracks capacity and reserved seats per park/date/slot
  db.run(`CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    parkId TEXT NOT NULL,
    dateYMD TEXT NOT NULL,
    slotId TEXT NOT NULL,
    qty INTEGER NOT NULL,
    totalPrice REAL NOT NULL,
    email TEXT NOT NULL,
    createdAt TEXT NOT NULL
  )`);
});

// --- Get inventory info (creates row if missing) ---
app.get("/inventory/:parkId/:dateYMD/:slotId", (req, res) => {
  const { parkId, dateYMD, slotId } = req.params;
  if (!parkId || !dateYMD || !slotId) {
    return res.status(400).json({ success: false, message: "Missing parameters" });
  }

  db.get(
    "SELECT * FROM inventory WHERE parkId=? AND dateYMD=? AND slotId=?",
    [parkId, dateYMD, slotId],
    (err, row) => {
      if (err) return res.status(500).json({ success: false, message: "Database error" });

      if (row) return res.json({ success: true, data: row });
              // Row already exists → return it
      const id = `${parkId}_${dateYMD}_${slotId}`;       // No row yet → create with default capacity/reserved
      const capacity = 60;
      const reserved = 0;

      db.run(
        "INSERT INTO inventory (id, parkId, dateYMD, slotId, capacity, reserved) VALUES (?, ?, ?, ?, ?, ?)",
        [id, parkId, dateYMD, slotId, capacity, reserved],
        (err2) => {
          if (err2) return res.status(500).json({ success: false, message: "Database error" });
          res.json({ success: true, data: { id, parkId, dateYMD, slotId, capacity, reserved } });
        }
      );
    }
  );
});

// --- Make a reservation (test mode: logs email instead of sending) ---
app.post("/reserve", (req, res) => {
  const { parkId, dateYMD, slotId, qty, totalPrice, email } = req.body;
  if (!parkId || !dateYMD || !slotId || qty == null || totalPrice == null || !email) {
    return res.status(400).json({ success: false, message: "Missing parameters" });
  }
  // Simple unique ID based on timestamp
  const id = String(Date.now());

  db.serialize(() => {    
        // Get current inventory
    db.get(
      "SELECT * FROM inventory WHERE parkId=? AND dateYMD=? AND slotId=?",
      [parkId, dateYMD, slotId],
      (err, row) => {
        if (err) return res.status(500).json({ success: false, message: "Database error" });
        // Default values if no row exists yet
        const capacity = row?.capacity ?? 60;
        const reserved = row?.reserved ?? 0;
        // Check if enough seats remain
        if (reserved + qty > capacity) {
          return res.status(400).json({ success: false, message: "Not enough seats" });
        }

        const inventoryId = row?.id || `${parkId}_${dateYMD}_${slotId}`;
        // Update inventory reserved count
        db.run(
          "INSERT OR REPLACE INTO inventory (id, parkId, dateYMD, slotId, capacity, reserved) VALUES (?, ?, ?, ?, ?, ?)",
          [inventoryId, parkId, dateYMD, slotId, capacity, reserved + qty],
          (err2) => {
            if (err2) return res.status(500).json({ success: false, message: "Database error" });
            // Insert order into orders table
            db.run(
              "INSERT INTO orders (id, parkId, dateYMD, slotId, qty, totalPrice, email, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
              [id, parkId, dateYMD, slotId, qty, totalPrice, email, new Date().toISOString()],
              (err3) => {
                if (err3) return res.status(500).json({ success: false, message: "Database error" });

                // Log confirmation (instead of sending email)
                console.log(`Reservation confirmed for ${email} (${qty} tickets at ${parkId} on ${dateYMD} ${slotId})`);

                // --- SEND RESPONSE ---
                res.json({ success: true, message: "Reservation confirmed (test mode)", data: { id } });
              }
            );
          }
        );
      }
    );
  });
});

// --- Update capacity for a slot ---
app.post("/updateCapacity", (req, res) => {
  const { parkId, dateYMD, slotId, capacity } = req.body;
  if (!parkId || !dateYMD || !slotId || capacity == null) {
    return res.status(400).json({ success: false, message: "Missing parameters" });
  }
  // Check current reserved count
  db.get(
    "SELECT reserved, id FROM inventory WHERE parkId=? AND dateYMD=? AND slotId=?",
    [parkId, dateYMD, slotId],
    (err, row) => {
      if (err) return res.status(500).json({ success: false, message: "Database error" });

      const reserved = row?.reserved ?? 0;
      const id = row?.id ?? `${parkId}_${dateYMD}_${slotId}`;
      // Prevent lowering capacity below already-reserved seats
      if (capacity < reserved) {
        return res.status(400).json({
          success: false,
          message: `Capacity cannot be less than reserved tickets (${reserved})`,
        });
      }
      // Insert or update capacity in inventory
      db.run(
        `INSERT INTO inventory (id, parkId, dateYMD, slotId, capacity, reserved)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET capacity=excluded.capacity`,
        [id, parkId, dateYMD, slotId, capacity, reserved],
        (err2) => {
          if (err2) return res.status(500).json({ success: false, message: "Database error" });
          res.json({ success: true, message: "Capacity updated" });
        }
      );
    }
  );
});

// --- Get all orders (for admin use) ---
app.get("/orders", (req, res) => {
  db.all("SELECT * FROM orders ORDER BY createdAt DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, data: rows });
  });
});

// --- Get reservations by email ---
app.get("/reservations", (req, res) => {
  const email = req.query.email;
  if (!email) return res.status(400).json({ success: false, message: "Missing email" });

  db.all("SELECT * FROM orders WHERE email=? ORDER BY createdAt DESC", [email], (err, rows) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, data: rows });
  });
});
// Start server on port 3001
app.listen(3001, () => console.log("Server running on port 3001"));
