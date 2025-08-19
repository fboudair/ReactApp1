import React, { useState, useEffect } from "react";
import axios from "axios";

const AdminPanel = () => {
    // --- State variables ---
  const [parkId, setParkId] = useState("lakeview"); // Default park
  const [date, setDate] = useState(""); // Selected date
  const [slot, setSlot] = useState("09-12"); // Selected time slot
  const [capacity, setCapacity] = useState(60); // Capacity for the slot
  const [reserved, setReserved] = useState(0); // How many tickets are reserved
  const [message, setMessage] = useState(""); // Status / error messages
  const [orders, setOrders] = useState([]);  // All reservations (for export)
  // Available slots in the system
  const slots = ["09-12", "12-15", "15-18"];
  // --- Fetch inventory whenever park/date/slot changes ---
  useEffect(() => {
    if (!date) return; // Do nothing if no date is selected

    axios
      .get(`http://localhost:3001/inventory/${parkId}/${date}/${slot}`)
      .then((res) => {
        if (res.data.success && res.data.data) {
          setCapacity(res.data.data.capacity);
          setReserved(res.data.data.reserved);
          setMessage("");  // Clear message if successful
        }
      })
      .catch((err) => {
        console.error(err);
        setMessage("Error fetching inventory");
      });
  }, [parkId, date, slot]);

  // --- Fetch all orders once on load (for CSV export) ---
  useEffect(() => {
    axios
      .get("http://localhost:3001/orders")
      .then((res) => {
        if (res.data.success) setOrders(res.data.data);
      })
      .catch((err) => console.error(err));
  }, []);
  // --- Save capacity update to backend ---
  const handleSave = () => {
    if (!date) {
      setMessage("Please select a date.");
      return;
    }
    // Prevent lowering capacity below reserved count
    if (capacity < reserved) {
      setMessage(`Capacity cannot be less than reserved tickets (${reserved})`);
      return;
    }

    axios
      .post("http://localhost:3001/updateCapacity", {
        parkId,
        dateYMD: date,
        slotId: slot,
        capacity,
      })
      .then((res) => {
        if (res.data.success) {
          setMessage(`Capacity updated for ${parkId} on ${date} (${slot})`);
        } else {
          setMessage(res.data.message || "Error updating capacity");
        }
      })
      .catch((err) => {
        console.error(err);
        setMessage("Error updating capacity");
      });
  };
  // --- Export all orders to a CSV file ---
  const exportCSV = () => {
    if (!orders.length) {
      setMessage("No orders to export");
      return;
    }
    // Fields in CSV file
    const fields = ["id","parkId","dateYMD","slotId","qty","totalPrice","email","createdAt"];
    const csvRows = [
      fields.join(","), // header row
      ...orders.map(o => fields.map(f => `"${o[f]}"`).join(",")) // quote each field
    ];
    // Convert to blob and trigger browser download
    const csv = csvRows.join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `orders_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-4 border rounded shadow-md max-w-md">
      <h2 className="text-xl font-bold mb-2">Admin Panel</h2>

      <label>Park ID: </label>
      <input
        type="text"
        value={parkId}
        onChange={(e) => setParkId(e.target.value)}
        className="border p-1 mb-2 w-full"
      />

      <label>Date: </label>
      <input
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className="border p-1 mb-2 w-full"
      />

      <label>Slot: </label>
      <select
        value={slot}
        onChange={(e) => setSlot(e.target.value)}
        className="border p-1 mb-2 w-full"
      >
        {slots.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>

      <label>Capacity: </label>
      <input
        type="number"
        min={reserved}
        value={capacity}
        onChange={(e) => setCapacity(Number(e.target.value))}
        className="border p-1 mb-2 w-full"
      />

      <p>Reserved tickets: {reserved}</p>

      <button
        onClick={handleSave}
        className="bg-blue-500 text-white px-4 py-2 rounded mr-2"
      >
        Save Capacity
      </button>

      <button
        onClick={exportCSV}
        className="bg-green-500 text-white px-4 py-2 rounded"
      >
        Export reservation to CSV
      </button>

      {message && <p className="mt-2 text-green-600">{message}</p>}
    </div>
  );
};

export default AdminPanel;
