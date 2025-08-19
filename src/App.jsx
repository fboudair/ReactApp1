import { useEffect, useState, useRef } from "react";
import AdminPanel from "./Admin.jsx";
import "./App.css";

const PARKS = [
  { id: "lakeview", name: "Lakeview Conservation Area" },
  { id: "cedar", name: "Cedar Ridge Conservation Area" },
  { id: "maple", name: "Maple Grove Conservation Area" },
  { id: "riverside", name: "Riverside Conservation Area" },
];

const TIME_SLOTS = [
  { id: "09-12", label: "09:00-12:00" },
  { id: "12-15", label: "12:00-15:00" },
  { id: "15-18", label: "15:00-18:00" },
];

const TICKET_PRICE = 15;
const SLOT_CUTOFF = { "09-12": 8, "12-15": 11, "15-18": 14 };

function todayYMD() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function App() {
  const [parkId, setParkId] = useState(PARKS[0].id);
  const [dateYMD, setDateYMD] = useState(todayYMD());
  const [slotId, setSlotId] = useState(TIME_SLOTS[0].id);
  const [qty, setQty] = useState(1);
  const [remaining, setRemaining] = useState(60);
  const [orders, setOrders] = useState([]);
  const [note, setNote] = useState("");
  const [email, setEmail] = useState("");
  const [showAdmin, setShowAdmin] = useState(false);
  const slotButtonsRef = useRef([]);

  const isSlotDisabled = (slotId, dateYMD) => {
    const now = new Date();
    const todayStr = todayYMD();
    if (dateYMD < todayStr) return true;
    if (dateYMD > todayStr) return false;
    const cutoffHour = SLOT_CUTOFF[slotId] ?? 0;
    return now.getHours() >= cutoffHour;
  };

  const fetchInventory = async () => {
    try {
      const res = await fetch(
        `http://localhost:3001/inventory/${parkId}/${dateYMD}/${slotId}`
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.message || "Failed to fetch inventory");
      const capacity = data.data.capacity ?? 60;
      const reserved = data.data.reserved ?? 0;
      setRemaining(Math.max(0, capacity - reserved));
      setNote("");
    } catch (err) {
      console.error(err);
      setRemaining(0);
      setNote(err.message || "Error fetching capacity");
    }
  };

  const fetchOrders = async () => {
    if (!email) {
      setOrders([]);
      return;
    }
    try {
      const res = await fetch(
        `http://localhost:3001/reservations?email=${encodeURIComponent(email)}`
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.message || "Failed to fetch reservations");
      setOrders(data.data);
    } catch (err) {
      console.error(err);
      setOrders([]);
      setNote(err.message || "Error fetching reservations");
    }
  };

  useEffect(() => { fetchInventory(); }, [parkId, dateYMD, slotId]);
  useEffect(() => { fetchOrders(); }, [email]);

  const totalPrice = qty * TICKET_PRICE;

  const reserve = async () => {
    if (!email) return setNote("Please enter your email");
    if (qty < 1) return setNote("Please select at least 1 ticket");
    if (qty > remaining) return setNote(`Only ${remaining} seats left`);
    if (isSlotDisabled(slotId, dateYMD)) return setNote("Booking cutoff reached");

    try {
      const res = await fetch("http://localhost:3001/reserve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parkId, dateYMD, slotId, qty, totalPrice, email }),
      });
      const data = await res.json();
      if (data.success) {
        setNote(data.message || "Reservation confirmed!");
        await fetchInventory();
        await fetchOrders();
        if (qty > remaining) setQty(1);
      } else {
        setNote(data.message || "Reservation failed");
      }
    } catch (err) {
      console.error(err);
      setNote(err.message || "Error making reservation");
    }
  };

  const handleSlotKeyDown = (e, index) => {
    if (e.key === "ArrowRight") {
      const next = (index + 1) % TIME_SLOTS.length;
      slotButtonsRef.current[next].focus();
    } else if (e.key === "ArrowLeft") {
      const prev = (index - 1 + TIME_SLOTS.length) % TIME_SLOTS.length;
      slotButtonsRef.current[prev].focus();
    } else if (e.key === "Enter" || e.key === " ") {
      setSlotId(TIME_SLOTS[index].id);
    }
  };

  if (showAdmin)
    return (
      <div className="app-container">
        <div className="overlay">
          <button onClick={() => setShowAdmin(false)} className="btn-back">
            Back
          </button>
          <AdminPanel />
        </div>
      </div>
    );

  return (
    <div className="app-container">
      <div className="overlay">
        <button onClick={() => setShowAdmin(true)} className="btn-admin">
          Admin Panel
        </button>
        <h1>Conservation Reservations</h1>

        <div className="form-group">
          <label htmlFor="email">Email:</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label htmlFor="park-select">Park:</label>
          <select
            id="park-select"
            value={parkId}
            onChange={(e) => setParkId(e.target.value)}
          >
            {PARKS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="date-select">Date:</label>
          <input
            id="date-select"
            type="date"
            value={dateYMD}
            min={todayYMD()}
            onChange={(e) => setDateYMD(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>Slot:</label>
          <div role="radiogroup" aria-label="Time Slots">
            {TIME_SLOTS.map((s, index) => {
              const disabled = isSlotDisabled(s.id, dateYMD) || remaining === 0;
              const isSelected = slotId === s.id;
              return (
                <button
                  key={s.id}
                  ref={(el) => (slotButtonsRef.current[index] = el)}
                  onClick={() => setSlotId(s.id)}
                  onKeyDown={(e) => handleSlotKeyDown(e, index)}
                  disabled={disabled}
                  aria-checked={isSelected}
                  role="radio"
                  tabIndex={isSelected ? 0 : -1}
                  aria-disabled={disabled}
                  className={`slot-button ${isSelected ? "selected" : ""}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="qty-input">Tickets:</label>
          <input
            id="qty-input"
            type="number"
            min="1"
            max={remaining}
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
          />
        </div>

        <div>Total: ${totalPrice}</div>
        <button onClick={reserve} className="btn-reserve">
          Reserve
        </button>

        <div aria-live="polite" className="note">
          {note}
        </div>

        <h2>My Reservations</h2>
        <ul>
          {orders.map((o) => {
            const parkName = PARKS.find((p) => p.id === o.parkId)?.name || o.parkId;
            const slotLabel = TIME_SLOTS.find((s) => s.id === o.slotId)?.label || o.slotId;
            return (
              <li key={o.id}>
                {parkName} - {o.dateYMD} - {slotLabel} ({o.qty} tickets)
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
