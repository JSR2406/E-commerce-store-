import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import http from "../api/http";
import SectionHeading from "../components/SectionHeading";

export default function OrdersPage() {
  const { user } = useSelector((state) => state.auth);
  const [orders,setOrders] = useState([]);
  const [status,setStatus] = useState("idle");
  useEffect(() => {
    setOrders([]);
    if (!user) return;
    let active=true;
    setStatus("loading");
    http.get("/orders").then(({data})=>{
      if(active){setOrders(Array.isArray(data)?data:[]);setStatus("ready");}
    }).catch(()=>{if(active)setStatus("error");});
    return ()=>{active=false;};
  },[user?._id]);
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading eyebrow="Orders" title="Your historical order records"
        description="New order placement is disabled. Historical records do not establish payment confirmation." />
      {!user ? <p>Sign in to view your own historical records.</p>
        : status==="loading" ? <p>Loading...</p>
        : status==="error" ? <p role="alert">Order history unavailable.</p>
        : <div className="space-y-4">
          {orders.length===0 && <p>No historical records were returned.</p>}
          {orders.map(order=><section key={order._id} className="soft-panel rounded-[2rem] p-6">
            <p>{order._id}</p>
            <h3>Recorded legacy status: {order.status}</h3>
            <p>Payment status: unverified</p>
            <p>Recorded subtotal: {Number(order.subtotal).toFixed(2)} USD</p>
            {(order.items||[]).map((item,index)=><p key={index}>{item.name} × {item.quantity}</p>)}
          </section>)}
        </div>}
    </div>
  );
}
