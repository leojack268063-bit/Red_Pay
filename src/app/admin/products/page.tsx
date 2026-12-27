"use client";

import {useEffect,useState} from "react";
import {Trash2}from "lucide-react";
import {Button}from "@/components/ui/button";
import {Input}from "@/components/ui/input";
import {Label}from "@/components/ui/label";
import {Switch}from "@/components/ui/switch";
import {toast}from "sonner";

type Product={id:string;name:string;price:number|null;validity:string;uses:number;active:boolean};

export default function AdminProducts(){
 const[items,setItems]=useState<Product[]>([]);
 const[form,setForm]=useState({name:"",price:"",validity:"30 days",uses:"1"});
 useEffect(()=>{fetch("/api/admin/products").then(r=>r.json()).then(b=>setItems(b.products??[]));},[]);
 async function add(){const response=await fetch("/api/admin/products",{method:"POST",headers:{ "Content-Type":"application/json"},body:JSON.stringify({name:form.name,price:form.price,validity:form.validity,uses:form.uses})});const body=await response.json();if(!response.ok){toast.error(body.error??"Could not add product");return;}setItems((rows)=>[body.product,...rows]);setForm({name:"",price:"",validity:"30 days",uses:"1"});toast.success("Product added");}
 async function remove(id:string){const response=await fetch(`/api/admin/products?id=${id}`,{method:"DELETE"});if(!response.ok){toast.error("Could not delete product");return;}setItems((rows)=>rows.filter((row)=>row.id!==id));toast.success("Product deleted");}
 async function toggle(product:Product){const response=await fetch("/api/admin/products",{method:"PATCH",headers:{ "Content-Type":"application/json"},body:JSON.stringify({id:product.id,active:!product.active})});const body=await response.json();if(!response.ok){toast.error(body.error??"Could not update product");return;}setItems((rows)=>rows.map((row)=>row.id===product.id?body.product:row));}
 return <div className="space-y-5"><div><p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Access products</p><h1 className="mt-1 text-2xl font-black text-[#132238]">Withdrawal Keys</h1></div><section className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-black">Create key product</h2><div className="mt-4 grid gap-3 sm:grid-cols-2"><div><Label>Name</Label><Input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} className="mt-2"/></div><div><Label>Price</Label><Input value={form.price} onChange={e=>setForm({...form,price:e.target.value.replace(/\D/g,"")})} className="mt-2"/></div><div><Label>Validity</Label><Input value={form.validity} onChange={e=>setForm({...form,validity:e.target.value})} className="mt-2"/></div><div><Label>Uses</Label><Input value={form.uses} onChange={e=>setForm({...form,uses:e.target.value.replace(/\D/g,"")})} className="mt-2"/></div></div><Button onClick={add} className="mt-4 bg-[#ea1831] text-white">Add product</Button></section><section className="space-y-2">{items.map((product)=><div key={product.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4"><div className="min-w-0 flex-1"><p className="font-black text-[#132238]">{product.name}</p><p className="text-xs text-slate-400">{product.price?`₦${Number(product.price).toLocaleString("en-NG")}`:"Admin configured"} · {product.validity}</p></div><Switch checked={product.active} onCheckedChange={()=>toggle(product)}/><Button size="icon" variant="ghost" onClick={()=>remove(product.id)}><Trash2 size={16}/></Button></div>)}</section></div>;
}
