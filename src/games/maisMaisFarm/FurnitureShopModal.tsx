import React, { useState } from 'react';
import { Check, Paintbrush, Sofa, Sparkles, X } from 'lucide-react';
import {
  FLOOR_CATALOG,
  FURNITURE_CATALOG,
  normalizeHouseInterior,
  WALLPAPER_CATALOG,
} from './catalog';
import { FloorId, FurnitureId, HouseInteriorState, WallpaperId } from './types';

interface FurnitureShopModalProps {
  coins: number;
  houseInterior?: HouseInteriorState;
  onClose: () => void;
  onBuyOrEquipWallpaper: (id: WallpaperId) => Promise<{ ok: boolean; message: string }>;
  onBuyOrEquipFloor: (id: FloorId) => Promise<{ ok: boolean; message: string }>;
  onBuyFurniture: (id: FurnitureId) => Promise<{ ok: boolean; message: string }>;
  onEnterHouseDecorate: () => void;
  onToast: (msg: string) => void;
}

type ShopTab = 'furniture' | 'wallpapers' | 'floors';

export const FurnitureShopModal: React.FC<FurnitureShopModalProps> = ({
  coins,
  houseInterior,
  onClose,
  onBuyOrEquipWallpaper,
  onBuyOrEquipFloor,
  onBuyFurniture,
  onEnterHouseDecorate,
  onToast,
}) => {
  const [tab, setTab] = useState<ShopTab>('furniture');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const interior = normalizeHouseInterior(houseInterior);
  const hasFreeMural = interior.ownedWallpapers.includes('os_mais_mais_tag');
  const freePosterCount = interior.ownedFurniture.poster_mais_mais || 0;

  const runAction = async (
    key: string,
    action: () => Promise<{ ok: boolean; message: string }>
  ) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      const res = await action();
      if (res.message) {
        setFeedback(res);
        onToast(res.message);
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#1B0E06]/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[88dvh] rounded-t-3xl sm:rounded-3xl bg-[#F6DFB0] border-4 border-[#5C3317] text-[#451A03] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-b from-[#854D27] to-[#6B3A18] border-b-2 border-[#3A1B08] text-[#FFF5DC] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display font-bold text-base">
            <Sofa className="w-5 h-5 text-[#FDE047]" />
            <span>Loja de Móveis & Decoração</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-xl bg-[#3A1B08] border border-[#D99B52] text-xs font-mono font-bold text-[#FDE047] tabular-nums">
              {coins} ++COINS
            </span>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-[#3A1B08]/50 hover:bg-[#3A1B08] flex items-center justify-center cursor-pointer"
              aria-label="Fechar loja de móveis"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inline Action Feedback Banner */}
        {feedback && (
          <div
            className={`mx-4 mt-3 px-3 py-2 rounded-xl border-2 text-xs font-bold flex items-center justify-between gap-2 ${
              feedback.ok
                ? 'bg-[#DCFCE7] border-[#16A34A] text-[#14532D]'
                : 'bg-[#FEE2E2] border-[#DC2626] text-[#7F1D1D]'
            }`}
          >
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] underline opacity-75 hover:opacity-100 cursor-pointer shrink-0"
            >
              OK
            </button>
          </div>
        )}

        {/* Special Free Tag "OS MAIS MAIS" Gift Banner */}
        <div className="px-4 pt-3.5">
          <div className="p-3 rounded-2xl bg-gradient-to-r from-[#071430] via-[#0B2252] to-[#0047CC] border-2 border-[#38BDF8] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#FDE047]">
                <Sparkles className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span>BRINDE GRÁTIS DO CLUBE · TAG "OS MAIS MAIS"</span>
              </div>
              <p className="text-[11px] text-[#E0F2FE]">
                Resgate de graça o Mural Graffiti e o Quadro Neon exclusivos para sua parede!
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={busyKey !== null || interior.wallpaper === 'os_mais_mais_tag'}
                onClick={() => runAction('banner_wall', () => onBuyOrEquipWallpaper('os_mais_mais_tag'))}
                className="px-2.5 py-1.5 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] disabled:opacity-75 text-[#05122B] text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {interior.wallpaper === 'os_mais_mais_tag'
                  ? 'Mural Equipado ✓'
                  : hasFreeMural
                  ? 'Equipar Mural'
                  : 'Pegar Mural Grátis'}
              </button>
              <button
                type="button"
                disabled={busyKey !== null || freePosterCount >= 3}
                onClick={() => runAction('banner_poster', () => onBuyFurniture('poster_mais_mais'))}
                className="px-2.5 py-1.5 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-75 text-[#451A03] text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {freePosterCount >= 3
                  ? 'Quadro (3/3 ✓)'
                  : freePosterCount > 0
                  ? `Pegar +1 (${freePosterCount}/3)`
                  : 'Pegar Quadro'}
              </button>
            </div>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-4 pt-3 flex items-center gap-1.5">
          {(
            [
              { id: 'furniture', label: 'Móveis (14)' },
              { id: 'wallpapers', label: 'Paredes (6)' },
              { id: 'floors', label: 'Pisos (5)' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border-2 cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-[#FFF7E2] border-[#5C3317] text-[#451A03] shadow'
                  : 'bg-[#E5C997]/75 border-[#C89B62] text-[#78350F] hover:bg-[#FFF7E2]/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Catalog List */}
        <div className="p-4 overflow-y-auto space-y-2.5 flex-1 min-h-0">
          {tab === 'furniture' &&
            (Object.keys(FURNITURE_CATALOG) as FurnitureId[]).map((fid) => {
              const def = FURNITURE_CATALOG[fid];
              const owned = interior.ownedFurniture[fid] || 0;
              const zoneLabel =
                def.zone === 'wall' ? 'Parede' : def.zone === 'rug' ? 'Tapete' : 'Chão';
              return (
                <div
                  key={fid}
                  className={`p-3 rounded-2xl border-2 flex items-center justify-between gap-3 ${
                    def.isFreeTag
                      ? 'bg-[#EFF6FF] border-[#2563EB]'
                      : 'bg-[#FFF7E2] border-[#C89B62]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl border-2 border-[#5C3317]/60 shrink-0 flex items-center justify-center text-[10px] font-mono font-bold text-white shadow-inner"
                      style={{ backgroundColor: def.color }}
                    >
                      {zoneLabel.slice(0, 3).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold truncate">{def.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#E5C997] text-[#78350F]">
                          {zoneLabel}
                        </span>
                        {owned > 0 && (
                          <span className="text-[10px] font-mono font-bold text-[#15803D]">
                            Possui {owned}x
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#78350F] mt-0.5">{def.description}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => runAction(`furn_${fid}`, () => onBuyFurniture(fid))}
                    className={`px-3 py-2 rounded-xl border-2 text-xs font-bold whitespace-nowrap cursor-pointer shrink-0 disabled:opacity-70 ${
                      def.cost === 0
                        ? 'bg-[#0066FF] hover:bg-[#0047CC] border-[#1E3A8A] text-white'
                        : 'bg-[#D97706] hover:bg-[#B45309] border-[#78350F] text-white'
                    }`}
                  >
                    {def.cost === 0 ? 'GRÁTIS' : `${def.cost} ++`}
                  </button>
                </div>
              );
            })}

          {tab === 'wallpapers' &&
            (Object.keys(WALLPAPER_CATALOG) as WallpaperId[]).map((wid) => {
              const def = WALLPAPER_CATALOG[wid];
              const owned = interior.ownedWallpapers.includes(wid);
              const equipped = interior.wallpaper === wid;
              return (
                <div
                  key={wid}
                  className={`p-3 rounded-2xl border-2 flex items-center justify-between gap-3 ${
                    def.isFreeTag
                      ? 'bg-[#EFF6FF] border-[#2563EB]'
                      : 'bg-[#FFF7E2] border-[#C89B62]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl border-2 border-[#5C3317] shrink-0 flex items-center justify-center relative overflow-hidden"
                      style={{ backgroundColor: def.previewBg }}
                    >
                      <span
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: def.previewAccent }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold">{def.name}</span>
                        {def.isFreeTag && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#0066FF] text-white">
                            GRÁTIS
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#78350F] mt-0.5">{def.description}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={equipped || busyKey !== null}
                    onClick={() => runAction(`wall_${wid}`, () => onBuyOrEquipWallpaper(wid))}
                    className={`px-3 py-2 rounded-xl border-2 text-xs font-bold whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1 disabled:opacity-80 ${
                      equipped
                        ? 'bg-[#DCFCE7] border-[#16A34A] text-[#15803D] cursor-default'
                        : owned
                        ? 'bg-[#E5B87B] hover:bg-[#D4A15E] border-[#854D27] text-[#451A03]'
                        : def.cost === 0
                        ? 'bg-[#0066FF] hover:bg-[#0047CC] border-[#1E3A8A] text-white'
                        : 'bg-[#D97706] hover:bg-[#B45309] border-[#78350F] text-white'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Aplicado</span>
                      </>
                    ) : owned ? (
                      'Aplicar'
                    ) : def.cost === 0 ? (
                      'Pegar Grátis'
                    ) : (
                      `${def.cost} ++`
                    )}
                  </button>
                </div>
              );
            })}

          {tab === 'floors' &&
            (Object.keys(FLOOR_CATALOG) as FloorId[]).map((fid) => {
              const def = FLOOR_CATALOG[fid];
              const owned = interior.ownedFloors.includes(fid);
              const equipped = interior.floor === fid;
              return (
                <div
                  key={fid}
                  className="p-3 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl border-2 border-[#5C3317] shrink-0 grid grid-cols-2 overflow-hidden"
                      style={{ backgroundColor: def.previewBg }}
                    >
                      <span style={{ backgroundColor: def.previewAccent }} />
                      <span />
                      <span />
                      <span style={{ backgroundColor: def.previewAccent }} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold">{def.name}</div>
                      <p className="text-xs text-[#78350F] mt-0.5">{def.description}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={equipped || busyKey !== null}
                    onClick={() => runAction(`floor_${fid}`, () => onBuyOrEquipFloor(fid))}
                    className={`px-3 py-2 rounded-xl border-2 text-xs font-bold whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1 disabled:opacity-80 ${
                      equipped
                        ? 'bg-[#DCFCE7] border-[#16A34A] text-[#15803D] cursor-default'
                        : owned
                        ? 'bg-[#E5B87B] hover:bg-[#D4A15E] border-[#854D27] text-[#451A03]'
                        : 'bg-[#D97706] hover:bg-[#B45309] border-[#78350F] text-white'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Aplicado</span>
                      </>
                    ) : owned ? (
                      'Aplicar'
                    ) : (
                      `${def.cost} ++`
                    )}
                  </button>
                </div>
              );
            })}
        </div>

        {/* Footer Shortcut to Enter House & Decorate */}
        <div className="px-4 py-3 bg-[#E5C997] border-t-2 border-[#C89B62] flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold text-[#78350F]">
            Dica: entre na casa para mover ou posicionar seus móveis!
          </span>
          <button
            type="button"
            onClick={onEnterHouseDecorate}
            className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border-2 border-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Paintbrush className="w-3.5 h-3.5" />
            <span>Decorar Casa</span>
          </button>
        </div>
      </div>
    </div>
  );
};
