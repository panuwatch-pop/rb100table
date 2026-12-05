'use client';

import React, { useState, useEffect } from 'react';
import {
  CupSoda,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Truck,
  MapPin,
  Upload,
  CheckCircle2,
  AlertCircle,
  QrCode,
  Sparkles
} from 'lucide-react';
import { CupType, CupOrderItem } from '@/lib/db';
import { formatThaiDateTime } from '@/lib/date';

interface CupShopProps {
  onBackToMap: () => void;
}

export default function CupShop({ onBackToMap }: CupShopProps) {
  const [cupTypes, setCupTypes] = useState<CupType[]>([]);
  const [shippingFee, setShippingFee] = useState(50);
  const [promptpayNumber, setPromptpayNumber] = useState('');
  const [promptpayName, setPromptpayName] = useState('');
  const [promptpayQrImage, setPromptpayQrImage] = useState('/krungthai_qr.jpg');
  const [promptpayBank, setPromptpayBank] = useState('ธนาคารกรุงไทย');
  const [loading, setLoading] = useState(true);

  const [activeViews, setActiveViews] = useState<Record<number, 'front' | 'back'>>({});

  // Cart: Map of key `${cup_type_id}-${variant}`
  const [cartItems, setCartItems] = useState<Record<string, {
    cup_type_id: number;
    cup_name: string;
    variant: string;
    quantity: number;
    unit_price: number;
  }>>({});

  // Checkout Form State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerBatch, setCustomerBatch] = useState('');
  const [deliveryType, setDeliveryType] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [note, setNote] = useState('');
  const [paymentChoice, setPaymentChoice] = useState<'unpaid' | 'paid'>('paid');
  const [slipFile, setSlipFile] = useState<File | null>(null);
  const [slipPreview, setSlipPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Success Modal State
  const [successOrder, setSuccessOrder] = useState<any | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/cups')
      .then(res => res.json())
      .then(json => {
        if (json.success && json.data) {
          setCupTypes(json.data.cup_types || []);
          setShippingFee(json.data.shipping_fee || 50);
          setPromptpayNumber(json.data.promptpay_number || '');
          setPromptpayName(json.data.promptpay_name || '');
          setPromptpayQrImage(json.data.promptpay_qr_image || '/krungthai_qr.jpg');
          setPromptpayBank(json.data.promptpay_bank || 'ธนาคารกรุงไทย');

          const initialViews: Record<number, 'front' | 'back'> = {};
          (json.data.cup_types || []).forEach((c: CupType) => {
            initialViews[c.id] = 'front';
          });
          setActiveViews(initialViews);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const setCupView = (cupId: number, view: 'front' | 'back') => {
    setActiveViews(prev => ({ ...prev, [cupId]: view }));
  };

  const getVariants = (cup: CupType): string[] => {
    try {
      const parsed = JSON.parse(cup.variants_json || '["มาตรฐาน"]');
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
    return ['มาตรฐาน'];
  };

  const updateQuantity = (cup: CupType, variant: string, delta: number) => {
    const key = `${cup.id}-${variant}`;
    setCartItems(prev => {
      const current = prev[key];
      const newQty = (current ? current.quantity : 0) + delta;

      if (newQty <= 0) {
        const next = { ...prev };
        delete next[key];
        return next;
      }

      return {
        ...prev,
        [key]: {
          cup_type_id: cup.id,
          cup_name: cup.name,
          variant,
          quantity: newQty,
          unit_price: cup.price
        }
      };
    });
  };

  const setExactQuantity = (cup: CupType, variant: string, exactQty: number) => {
    const key = `${cup.id}-${variant}`;
    const safeQty = Math.max(0, Math.min(999, Math.floor(exactQty) || 0));
    setCartItems(prev => {
      if (safeQty <= 0) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return {
        ...prev,
        [key]: {
          cup_type_id: cup.id,
          cup_name: cup.name,
          variant,
          quantity: safeQty,
          unit_price: cup.price
        }
      };
    });
  };

  const getQuantityForVariant = (cupId: number, variant: string) => {
    return cartItems[`${cupId}-${variant}`]?.quantity || 0;
  };

  const cartList = Object.values(cartItems);
  const totalCupCount = cartList.reduce((sum, item) => sum + item.quantity, 0);
  const cupsSubtotal = cartList.reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);
  const finalShippingFee = deliveryType === 'delivery' && totalCupCount > 0 ? shippingFee : 0;
  const grandTotal = cupsSubtotal + finalShippingFee;

  const handleSlipChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSlipFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setSlipPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totalCupCount === 0) {
      setErrorMsg('กรุณาเลือกแก้วที่ต้องการสั่งซื้ออย่างน้อย 1 ใบ');
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg('กรุณากรอกชื่อ-นามสกุล และเบอร์โทรศัพท์ติดต่อ');
      return;
    }
    if (deliveryType === 'delivery' && !deliveryAddress.trim()) {
      setErrorMsg('กรุณากรอกที่อยู่สำหรับจัดส่งพัสดุ');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      let uploadedSlipUrl = '';
      if (paymentChoice === 'paid' && slipFile) {
        const formData = new FormData();
        formData.append('file', slipFile);
        const upRes = await fetch('/api/upload', { method: 'POST', body: formData });
        const upData = await upRes.json();
        if (upData.success) {
          uploadedSlipUrl = upData.url;
        }
      }

      const itemsPayload: CupOrderItem[] = cartList.map(c => ({
        cup_type_id: c.cup_type_id,
        cup_name: c.cup_name,
        variant: c.variant,
        quantity: c.quantity,
        unit_price: c.unit_price,
        subtotal: c.quantity * c.unit_price
      }));

      const res = await fetch('/api/cups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          customer_batch: customerBatch.trim(),
          delivery_type: deliveryType,
          delivery_address: deliveryAddress.trim(),
          items: itemsPayload,
          payment_status: paymentChoice,
          slip_url: uploadedSlipUrl,
          note: note.trim()
        })
      });

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'บันทึกการสั่งจองแก้วไม่สำเร็จ');
      }

      setSuccessOrder(data.data.order);
      setQrCodeUrl(data.data.qr_code_url);
      setCartItems({});
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-emerald-900 text-white p-5 sm:p-8 rounded-3xl shadow-xl relative overflow-hidden border border-white/10">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-400/20">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>แก้วสำหรับงาน 2 มีนาคม 2570</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight">
              แก้วที่ระลึก สำหรับงาน 2 มีนาคม 2570
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              แก้วสแตนเลสเก็บอุณหภูมิที่ระลึกงานเลี้ยงรุ่น • สั่งจองล่วงหน้าได้ทั้งรับเองหน้างานและจัดส่งพัสดุถึงบ้าน
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onBackToMap}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all cursor-pointer shadow-md shadow-emerald-500/20"
            >
              กลับไปผังโต๊ะ
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20 text-slate-500 text-sm">กำลังโหลดข้อมูลแก้วที่ระลึก...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 7 COLS: Cup Catalog Cards */}
          <div className="lg:col-span-7 space-y-5">
            {cupTypes.map(cup => {
              const currentView = activeViews[cup.id] || 'front';
              const displayImg = currentView === 'front' ? (cup.image_front || '/cup_front.svg') : (cup.image_back || cup.image_front || '/cup_back.svg');
              const variants = getVariants(cup);

              return (
                <div
                  key={cup.id}
                  className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-all p-4 sm:p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    {/* Cup Image with Front/Back Switcher */}
                    <div className="sm:col-span-5 bg-slate-50 rounded-2xl p-2 border border-slate-100 flex flex-col items-center justify-center relative">
                      <div className="w-full aspect-square max-w-[260px] mx-auto flex items-center justify-center overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={displayImg}
                          alt={cup.name}
                          className="w-full h-full object-contain drop-shadow-sm transition-all duration-300"
                        />
                      </div>

                      <div className="mt-2 flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setCupView(cup.id, 'front')}
                          className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                            currentView === 'front'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          ภาพด้านหน้า
                        </button>
                        <button
                          type="button"
                          onClick={() => setCupView(cup.id, 'back')}
                          className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                            currentView === 'back'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          ภาพด้านหลัง
                        </button>
                      </div>
                    </div>

                    {/* Cup Info & Quantity Selection */}
                    <div className="sm:col-span-7 space-y-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-extrabold text-slate-900 text-base leading-snug">
                            {cup.name}
                          </h3>
                        </div>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="text-xl font-black text-emerald-700">
                            {cup.price.toLocaleString()} บาท
                          </span>
                          <span className="text-[11px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            ต่อ 1 ใบ
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          {cup.description}
                        </p>
                      </div>

                      {/* Variant / Quantity Selector */}
                      <div className="pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-2">
                          <span>เลือกจำนวนที่ต้องการสั่ง:</span>
                        </div>

                        {variants.length === 1 ? (
                          (() => {
                            const variant = variants[0];
                            const qty = getQuantityForVariant(cup.id, variant);
                            return (
                              <div className={`rounded-2xl border p-3.5 space-y-3 transition-all ${
                                qty > 0
                                  ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20'
                                  : 'border-slate-200 bg-slate-50/70'
                              }`}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <CupSoda className="w-4 h-4 text-emerald-600" />
                                    <span className="text-xs font-bold text-slate-800">
                                      จำนวนที่ต้องการสั่ง (ใบ)
                                    </span>
                                  </div>

                                  {/* Always-visible Stepper + Direct Number Input */}
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => updateQuantity(cup, variant, -1)}
                                      disabled={qty <= 0}
                                      aria-label="ลดจำนวน"
                                      className="w-9 h-9 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-slate-700 flex items-center justify-center font-bold cursor-pointer shadow-2xs"
                                    >
                                      <Minus className="w-4 h-4" />
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      max={999}
                                      value={qty}
                                      onChange={(e) => setExactQuantity(cup, variant, parseInt(e.target.value, 10))}
                                      aria-label="ใส่จำนวนแก้ว"
                                      className="w-16 h-9 text-center font-extrabold text-emerald-800 text-base bg-white border border-emerald-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => updateQuantity(cup, variant, 1)}
                                      aria-label="เพิ่มจำนวน"
                                      className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center font-bold cursor-pointer shadow-xs"
                                    >
                                      <Plus className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                {/* Quick-pick Quantity Buttons */}
                                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/70">
                                  <span className="text-[11px] text-slate-500 mr-1">เลือกด่วน:</span>
                                  {[1, 2, 3, 5, 10].map(preset => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => setExactQuantity(cup, variant, preset)}
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${
                                        qty === preset
                                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:text-emerald-700'
                                      }`}
                                    >
                                      {preset} ใบ
                                    </button>
                                  ))}
                                  {qty > 0 && (
                                    <span className="ml-auto text-xs font-extrabold text-emerald-700">
                                      รวม {(qty * cup.price).toLocaleString()} บาท
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                            {variants.map(variant => {
                              const qty = getQuantityForVariant(cup.id, variant);
                              const isSelected = qty > 0;

                              return (
                                <div
                                  key={variant}
                                  className={`rounded-xl border p-2 text-center transition-all flex flex-col justify-between ${
                                    isSelected
                                      ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20'
                                      : 'border-slate-200 bg-white hover:border-slate-300'
                                  }`}
                                >
                                  <span className="font-extrabold text-xs text-slate-800">{variant}</span>
                                  <div className="flex items-center justify-center gap-1 mt-1.5">
                                    {qty > 0 ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => updateQuantity(cup, variant, -1)}
                                          className="w-5 h-5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-bold cursor-pointer"
                                        >
                                          <Minus className="w-3 h-3" />
                                        </button>
                                        <span className="w-5 text-center font-bold text-emerald-700 text-xs">
                                          {qty}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => updateQuantity(cup, variant, 1)}
                                          className="w-5 h-5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center text-xs font-bold cursor-pointer"
                                        >
                                          <Plus className="w-3 h-3" />
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => updateQuantity(cup, variant, 1)}
                                        className="w-full py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 hover:text-emerald-600 text-slate-600 text-[11px] font-semibold transition-all cursor-pointer"
                                      >
                                        + เลือก
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* RIGHT 5 COLS: Cart & Checkout Form */}
          <div className="lg:col-span-5 sticky top-20 space-y-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-md p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">สรุปคำสั่งจองแก้ว (งาน 2 มีนาคม 2570)</h2>
                    <p className="text-[11px] text-slate-500">เลือกแก้วแล้ว {totalCupCount} ใบ</p>
                  </div>
                </div>

                {totalCupCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setCartItems({})}
                    className="text-xs text-rose-600 hover:text-rose-800 font-semibold cursor-pointer"
                  >
                    ล้างตะกร้า
                  </button>
                )}
              </div>

              {/* Cart Items List */}
              {totalCupCount === 0 ? (
                <div className="py-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-400 text-xs">
                  <CupSoda className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                  กรุณาเลือกแบบแก้วและจำนวนที่ต้องการทางด้านซ้ายมือ
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {cartList.map(item => {
                    const key = `${item.cup_type_id}-${item.variant}`;
                    return (
                      <div key={key} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                        <div className="flex-1 min-w-0 pr-2">
                          <div className="font-bold text-slate-800 truncate">{item.cup_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {item.variant !== 'มาตรฐาน' ? `แบบ: ${item.variant} • ` : ''}
                            จำนวน <strong className="text-emerald-700">{item.quantity}</strong> ใบ ({(item.quantity * item.unit_price).toLocaleString()} บ.)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCartItems(prev => {
                              const next = { ...prev };
                              delete next[key];
                              return next;
                            });
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Delivery Option */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-800">
                  ช่องทางการรับสินค้า <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setDeliveryType('pickup')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2 ${
                      deliveryType === 'pickup'
                        ? 'border-emerald-600 bg-emerald-50/70 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                        : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    <MapPin className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                    <div>
                      <div>รับเองหน้างาน</div>
                      <div className="text-[10px] font-normal text-slate-500">ฟรี ไม่มีค่าส่ง</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryType('delivery')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2 ${
                      deliveryType === 'delivery'
                        ? 'border-emerald-600 bg-emerald-50/70 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                        : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    <Truck className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                    <div>
                      <div>จัดส่งพัสดุ</div>
                      <div className="text-[10px] font-normal text-slate-500">ค่าส่ง +{shippingFee} บาท</div>
                    </div>
                  </button>
                </div>

                {deliveryType === 'delivery' && (
                  <div className="pt-1 animate-in fade-in duration-200">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      ที่อยู่สำหรับจัดส่งพัสดุ (พร้อมรหัสไปรษณีย์) <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={deliveryAddress}
                      onChange={e => setDeliveryAddress(e.target.value)}
                      placeholder="บ้านเลขที่ ถนน ตำบล/แขวง อำเภอ/เขต จังหวัด รหัสไปรษณีย์"
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Customer Info */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ชื่อ-นามสกุล ผู้สั่งซื้อ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    placeholder="เช่น สมชาย ใจดี"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      เบอร์โทรติดต่อ <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={e => setCustomerPhone(e.target.value)}
                      placeholder="08X-XXX-XXXX"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      รุ่น / ห้องเรียน
                    </label>
                    <input
                      type="text"
                      value={customerBatch}
                      onChange={e => setCustomerBatch(e.target.value)}
                      placeholder="เช่น รุ่น 100 ปี / ห้อง 1"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Choice */}
              <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                <label className="block font-bold text-slate-800">
                  รูปแบบการสั่งซื้อ / ชำระเงิน <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentChoice('paid')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      paymentChoice === 'paid'
                        ? 'border-emerald-600 bg-emerald-50/80 text-emerald-950 ring-2 ring-emerald-500/20 font-bold shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs text-emerald-900 font-extrabold">
                      <span>💳 ซื้อเลย (ชำระทันที)</span>
                    </div>
                    <div className="text-[10px] text-emerald-700 mt-0.5 leading-tight">
                      สแกนจ่ายผ่าน PromptPay QR ทันที
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentChoice('unpaid')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      paymentChoice === 'unpaid'
                        ? 'border-amber-600 bg-amber-50/80 text-amber-950 ring-2 ring-amber-500/20 font-bold shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs text-amber-950 font-extrabold">
                      <span>📝 จองไว้ก่อน</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                      ระบุจำนวนไว้ก่อน ชำระเงินภายหลัง
                    </div>
                  </button>
                </div>

                {paymentChoice === 'paid' && (
                  <div className="mt-2 p-3.5 bg-gradient-to-b from-sky-50 to-blue-50 rounded-2xl border border-blue-200 space-y-2.5 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-blue-950 text-xs flex items-center gap-1.5">
                        <QrCode className="w-4 h-4 text-blue-600" />
                        <span>สแกน QR Code พร้อมเพย์เพื่อชำระเงิน</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white">
                        ยอดชำระ {grandTotal.toLocaleString()} บ.
                      </span>
                    </div>

                    <div className="bg-white p-2 rounded-xl border border-blue-100 shadow-xs max-w-[200px] mx-auto text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={promptpayQrImage || "/krungthai_qr.jpg"}
                        alt={`PromptPay QR Code ${promptpayBank || 'ธนาคารกรุงไทย'}`}
                        className="w-full h-auto object-contain rounded-lg"
                      />
                    </div>

                    <div className="text-center space-y-0.5 text-xs">
                      <div className="font-extrabold text-blue-950">
                        ชื่อบัญชี: <span className="text-slate-900">{promptpayName || 'นาย ศุภชัย พร้อมจิตต์'}</span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        พร้อมเพย์/เลขบัญชี: <strong className="text-slate-900 font-mono">{promptpayNumber || '3101500616030'}</strong> {promptpayBank ? `(${promptpayBank})` : ''}
                      </div>
                    </div>

                    <div className="pt-1 border-t border-blue-200/60">
                      <label className="block font-semibold text-blue-950 text-[11px] mb-1">
                        แนบสลิปโอนเงิน (ถ้ามี)
                      </label>
                      <label className="border border-dashed border-blue-300 hover:border-blue-500 rounded-lg p-2 flex items-center justify-center gap-2 cursor-pointer bg-white text-xs text-slate-600">
                        <Upload className="w-4 h-4 text-blue-600" />
                        <span>{slipFile ? slipFile.name : 'คลิกเพื่อเลือกไฟล์รูปสลิป'}</span>
                        <input type="file" accept="image/*" onChange={handleSlipChange} className="hidden" />
                      </label>
                      {slipPreview && (
                        <div className="text-center pt-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={slipPreview} alt="Slip" className="w-24 h-24 object-cover mx-auto rounded border" />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Price Calculation Summary */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>ค่าแก้วรวม ({totalCupCount} ใบ):</span>
                  <span>{cupsSubtotal.toLocaleString()} บาท</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>ค่าจัดส่งพัสดุ:</span>
                  <span>{finalShippingFee > 0 ? `${finalShippingFee} บาท` : 'ฟรี (0 บาท)'}</span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-extrabold text-slate-900">
                  <span>ยอดสุทธิที่ต้องชำระ:</span>
                  <span className="text-lg text-emerald-700">{grandTotal.toLocaleString()} บาท</span>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleSubmitOrder}
                disabled={isSubmitting || totalCupCount === 0}
                className="w-full py-3.5 bg-gradient-to-r from-emerald-700 to-teal-600 hover:from-emerald-800 hover:to-teal-700 text-white font-extrabold rounded-2xl shadow-lg shadow-emerald-500/25 transition-all text-sm disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting
                  ? 'กำลังประมวลผลคำสั่งซื้อ...'
                  : paymentChoice === 'paid'
                  ? `💳 ยืนยันการสั่งซื้อและชำระเงิน (${grandTotal.toLocaleString()} บาท)`
                  : `📝 ยืนยันการสั่งจองแก้วสำหรับงาน 2 มีนาคม 2570 (ชำระภายหลัง ${grandTotal.toLocaleString()} บาท)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ORDER SUCCESS MODAL */}
      {successOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">
                {successOrder.payment_status === 'paid'
                  ? '🎉 สั่งซื้อแก้วสำหรับงาน 2 มีนาคม 2570 และบันทึกการชำระเงินสำเร็จ!'
                  : '📝 บันทึกการสั่งจองแก้วสำหรับงาน 2 มีนาคม 2570 สำเร็จเรียบร้อยแล้ว!'}
              </h3>
              <div className="inline-block px-3 py-1 bg-emerald-50 text-emerald-800 rounded-full font-mono text-xs font-bold border border-emerald-200">
                รหัสออเดอร์: {successOrder.order_code}
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">ผู้สั่ง:</span>
                <span className="font-bold text-slate-800">{successOrder.customer_name} ({successOrder.customer_phone})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">วันที่และเวลาสั่งซื้อ:</span>
                <span className="font-semibold text-slate-800">{formatThaiDateTime(successOrder.created_at)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">จำนวนแก้ว:</span>
                <span className="font-bold text-emerald-700">{successOrder.total_quantity} ใบ</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ยอดรวมสุทธิ:</span>
                <span className="font-extrabold text-emerald-700 text-sm">{successOrder.total_price?.toLocaleString()} บาท</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">การรับสินค้า:</span>
                <span className="font-semibold text-slate-800">
                  {successOrder.delivery_type === 'delivery' ? 'จัดส่งพัสดุถึงบ้าน' : 'รับเองหน้างานเลี้ยงรุ่น'}
                </span>
              </div>
            </div>

            {successOrder.payment_status === 'paid' && (
              <div className="p-4 bg-blue-50 rounded-2xl border border-blue-200 text-center space-y-2">
                <div className="text-xs font-bold text-blue-900">QR Code สำหรับชำระเงินผ่านพร้อมเพย์</div>
                <div className="bg-white p-2 rounded-xl border border-blue-100 shadow-xs max-w-[200px] mx-auto text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrCodeUrl || promptpayQrImage || "/krungthai_qr.jpg"}
                    alt={`PromptPay QR Code ${promptpayBank || 'ธนาคารกรุงไทย'}`}
                    className="w-full h-auto object-contain rounded-lg"
                  />
                </div>
                <div className="text-[11px] text-slate-700">
                  <strong>{promptpayName || 'นาย ศุภชัย พร้อมจิตต์'}</strong> ({promptpayBank || 'ธนาคารกรุงไทย'})
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSuccessOrder(null)}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer"
            >
              ปิดหน้าต่างนี้
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
