'use client';

import React from 'react';
import { APP_VERSION } from '@/config/version';
import {
  Map,
  ListFilter,
  Search,
  ShieldCheck,
  RefreshCw,
  Layers,
  Shirt,
  CupSoda,
  ChevronRight
} from 'lucide-react';

interface NavbarProps {
  stats: {
    total_tables: number;
    available_tables: number;
    reserved_tables: number;
    paid_tables: number;
    locked_tables: number;
  };
  eventTitle: string;
  eventSubtitle?: string;
  viewMode: 'map' | 'list' | 'shirts' | 'cups';
  onViewModeChange: (mode: 'map' | 'list' | 'shirts' | 'cups') => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  isAdmin: boolean;
  onOpenAdmin: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export default function Navbar({
  eventTitle,
  eventSubtitle,
  viewMode,
  onViewModeChange,
  searchQuery,
  onSearchChange,
  isAdmin,
  onOpenAdmin,
  onRefresh,
  isRefreshing
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs transition-all">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5">
        {/* Top bar: Brand Title & Secondary Controls */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-blue-700 to-indigo-500 flex items-center justify-center text-white font-bold shadow-md shadow-blue-500/20 shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="text-sm sm:text-lg font-extrabold text-slate-900 leading-tight truncate">
                  {eventTitle || 'ระบบจองโต๊ะงานเลี้ยงรุ่น'}
                </h1>
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200 shrink-0">
                  {APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                {eventSubtitle || 'ผังโต๊ะและการจองโต๊ะเข้าร่วมงาน • 2 มีนาคม 2570'}
              </p>
            </div>
          </div>

          {/* Secondary Quick Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                viewMode === 'list'
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">รายชื่อผู้จอง</span>
              <span className="sm:hidden">รายชื่อ</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              title="รีเฟรชข้อมูลสด"
              className={`p-1.5 sm:p-2 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-xl transition-all cursor-pointer ${
                isRefreshing ? 'animate-spin text-blue-600' : ''
              }`}
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer ${
                isAdmin
                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isAdmin ? 'แดชบอร์ดแอดมิน' : 'สำหรับผู้ดูแล'}</span>
              <span className="sm:hidden">{isAdmin ? 'แอดมิน' : 'ผู้ดูแล'}</span>
            </button>
          </div>
        </div>

        {/* Main CTA Row: Prominent 3-Button Bar (Table Map / Shirts / Cups) */}
        <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-2">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {/* Button 1: ผังโต๊ะ */}
            <button
              type="button"
              onClick={() => onViewModeChange('map')}
              className={`group relative flex flex-col sm:flex-row items-center sm:items-center justify-center sm:justify-start gap-1 sm:gap-3 py-2.5 px-1.5 sm:p-3 rounded-2xl border-2 text-center sm:text-left transition-all cursor-pointer ${
                viewMode === 'map'
                  ? 'bg-gradient-to-b sm:bg-gradient-to-r from-blue-600 to-indigo-600 border-blue-600 text-white shadow-md shadow-blue-500/20'
                  : 'bg-blue-50/60 sm:bg-white border-blue-200 hover:border-blue-500 hover:shadow-md text-slate-900'
              }`}
            >
              <div className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                viewMode === 'map'
                  ? 'bg-white/20 text-white'
                  : 'bg-blue-100 text-blue-700 group-hover:bg-blue-600 group-hover:text-white'
              }`}>
                <Map className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-base font-extrabold leading-tight">
                  <span className="sm:hidden">ผังโต๊ะ</span>
                  <span className="hidden sm:inline">ผังโต๊ะ &amp; จองโต๊ะ</span>
                </div>
                <div className={`text-[10px] sm:text-xs mt-0.5 leading-tight ${
                  viewMode === 'map' ? 'text-blue-100' : 'text-slate-500'
                }`}>
                  <span className="sm:hidden">จองโต๊ะ</span>
                  <span className="hidden sm:inline">กดเลือกโต๊ะบนผังได้ทันที</span>
                </div>
              </div>
              <ChevronRight className={`hidden sm:block w-5 h-5 shrink-0 ${
                viewMode === 'map' ? 'text-white/80' : 'text-blue-500'
              }`} />
            </button>

            {/* Button 2: สั่งซื้อเสื้อ */}
            <button
              type="button"
              onClick={() => onViewModeChange('shirts')}
              className={`group relative flex flex-col sm:flex-row items-center sm:items-center justify-center sm:justify-start gap-1 sm:gap-3 py-2.5 px-1.5 sm:p-3 rounded-2xl border-2 text-center sm:text-left transition-all cursor-pointer ${
                viewMode === 'shirts'
                  ? 'bg-gradient-to-b sm:bg-gradient-to-r from-indigo-600 to-violet-600 border-indigo-600 text-white shadow-md shadow-indigo-500/20'
                  : 'bg-indigo-50/60 sm:bg-white border-indigo-200 hover:border-indigo-500 hover:shadow-md text-slate-900'
              }`}
            >
              <span className="sm:hidden absolute -top-2 right-1 px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-amber-400 text-slate-900 shadow-2xs">
                300 บ.
              </span>
              <div className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                viewMode === 'shirts'
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-100 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white'
              }`}>
                <Shirt className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-center sm:justify-start gap-1.5">
                  <span className="text-xs sm:text-base font-extrabold leading-tight">
                    <span className="sm:hidden">สั่งเสื้อ</span>
                    <span className="hidden sm:inline">สั่งซื้อเสื้อ</span>
                  </span>
                  <span className={`hidden sm:inline-block px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                    viewMode === 'shirts'
                      ? 'bg-amber-400 text-slate-900'
                      : 'bg-amber-100 text-amber-800 border border-amber-200'
                  }`}>
                    300 บ.
                  </span>
                </div>
                <div className={`text-[10px] sm:text-xs mt-0.5 leading-tight ${
                  viewMode === 'shirts' ? 'text-indigo-100' : 'text-slate-500'
                }`}>
                  <span className="sm:hidden">2 มี.ค. 70</span>
                  <span className="hidden sm:inline">เสื้อสำหรับงาน 2 มีนาคม 2570</span>
                </div>
              </div>
              <ChevronRight className={`hidden sm:block w-5 h-5 shrink-0 ${
                viewMode === 'shirts' ? 'text-white/80' : 'text-indigo-500'
              }`} />
            </button>

            {/* Button 3: สั่งซื้อแก้ว */}
            <button
              type="button"
              onClick={() => onViewModeChange('cups')}
              className={`group relative flex flex-col sm:flex-row items-center sm:items-center justify-center sm:justify-start gap-1 sm:gap-3 py-2.5 px-1.5 sm:p-3 rounded-2xl border-2 text-center sm:text-left transition-all cursor-pointer ${
                viewMode === 'cups'
                  ? 'bg-gradient-to-b sm:bg-gradient-to-r from-emerald-600 to-teal-600 border-emerald-600 text-white shadow-md shadow-emerald-500/20'
                  : 'bg-emerald-50/60 sm:bg-white border-emerald-200 hover:border-emerald-500 hover:shadow-md text-slate-900'
              }`}
            >
              <span className="sm:hidden absolute -top-2 right-1 px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-rose-500 text-white shadow-2xs">
                ใหม่!
              </span>
              <div className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                viewMode === 'cups'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-100 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white'
              }`}>
                <CupSoda className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-center sm:justify-start gap-1.5">
                  <span className="text-xs sm:text-base font-extrabold leading-tight">
                    <span className="sm:hidden">สั่งแก้ว</span>
                    <span className="hidden sm:inline">สั่งซื้อแก้ว</span>
                  </span>
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-500 text-white">
                    ใหม่!
                  </span>
                </div>
                <div className={`text-[10px] sm:text-xs mt-0.5 leading-tight ${
                  viewMode === 'cups' ? 'text-emerald-100' : 'text-slate-500'
                }`}>
                  <span className="sm:hidden">2 มี.ค. 70</span>
                  <span className="hidden sm:inline">แก้วเก็บความเย็น 2 มีนาคม 2570</span>
                </div>
              </div>
              <ChevronRight className={`hidden sm:block w-5 h-5 shrink-0 ${
                viewMode === 'cups' ? 'text-white/80' : 'text-emerald-500'
              }`} />
            </button>
          </div>

          {/* Quick Table Search (visible when viewing Map or List) */}
          {(viewMode === 'map' || viewMode === 'list') && (
            <div className="relative w-full sm:w-72 sm:ml-auto">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="ค้นหาเลขโต๊ะ (1-107) หรือชื่อผู้จอง..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-slate-400"
              />
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
