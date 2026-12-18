import { ChevronUp, Plus } from 'lucide-react';
import React, { useState } from 'react';
import { getActiveAdapter } from '../adapters/registry';
import { UNASSIGNED_CONTAINER_ID, useTripStore } from '../store/useTripStore';
import type { TripDay } from '../types/trip';

interface QuickAddPlaceFormProps {
  days: TripDay[];
}

export const QuickAddPlaceForm: React.FC<QuickAddPlaceFormProps> = ({ days }) => {
  const addPoi = useTripStore((s) => s.addPoi);
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [targetContainerId, setTargetContainerId] = useState<string>(
    UNASSIGNED_CONTAINER_ID,
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const adapter = getActiveAdapter();
    addPoi({
      name: name.trim(),
      address: address.trim() || undefined,
      note: note.trim(),
      coordSystem: adapter.coordSystem,
      platform: 'manual',
      targetContainerId,
    });

    setName('');
    setAddress('');
    setNote('');
    setExpanded(false);
  };

  if (!expanded) {
    return (
      <div className="px-3 pt-2">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 py-1.5 text-[12px] font-medium text-blue-700 transition-colors hover:border-blue-400 hover:bg-blue-50"
        >
          <Plus className="h-3.5 w-3.5" />
          手动添加景点（兜底输入）
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-3 mt-2 rounded-xl border border-blue-200 bg-blue-50/40 p-2.5 text-[12px]"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold text-slate-700">手动添加新地点</span>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-200/60"
        >
          收起 <ChevronUp className="h-3 w-3" />
        </button>
      </div>

      <div className="space-y-1.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="景点/餐厅/酒店名称（必填）"
          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          autoFocus
        />

        <div className="grid grid-cols-5 gap-1.5">
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="城市或地址（选填，辅助路线搜索）"
            className="col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
          <select
            value={targetContainerId}
            onChange={(e) => setTargetContainerId(e.target.value)}
            className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value={UNASSIGNED_CONTAINER_ID}>放入：待选池</option>
            {days.map((d, idx) => (
              <option key={d.id} value={d.id}>
                放入：Day {idx + 1}
              </option>
            ))}
          </select>
        </div>

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="备注（如：周一闭馆 / 需提前预约）"
          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
        />

        <div className="flex justify-end gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="rounded-lg px-2.5 py-1 text-slate-500 hover:bg-slate-200/50"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="rounded-lg bg-blue-600 px-3 py-1 font-medium text-white hover:bg-blue-700 disabled:opacity-40"
          >
            加入行程
          </button>
        </div>
      </div>
    </form>
  );
};
