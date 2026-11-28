import React, { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Award,
  Coins,
  Gamepad2,
  Handshake,
  Play,
  Sparkles,
  Sprout,
  Trophy,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { UserPublic } from '../types';
import { MemberAvatar, Y2KStar } from '../components/Y2KStar';
import { computeLevelState } from './maisMaisFarm/catalog';
import { FarmProfileDoc } from './maisMaisFarm/types';

import farmBannerUrl from '../assets/images/farm_banner_hero_1795892081369.jpg';
import farmLogoUrl from '../assets/images/farm_logo_emblem_1795892081909.jpg';

interface GamesHubViewProps {
  currentUser: UserPublic;
  onLaunchMaisMaisFarm: () => void;
}

export const GamesHubView: React.FC<GamesHubViewProps> = ({
  currentUser,
  onLaunchMaisMaisFarm,
}) => {
  const [myFarm, setMyFarm] = useState<FarmProfileDoc | null>(null);
  const [topFarms, setTopFarms] = useState<FarmProfileDoc[]>([]);

  useEffect(() => {
    const unsubOwn = onSnapshot(
      doc(db, 'farm_profiles', currentUser.uid),
      (snap) => {
        setMyFarm(snap.exists() ? (snap.data() as FarmProfileDoc) : null);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `farm_profiles/${currentUser.uid}`);
      }
    );

    const unsubList = onSnapshot(
      query(collection(db, 'farm_profiles'), where('level', '>=', 1), limit(20)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as FarmProfileDoc);
        list.sort((a, b) => b.xp - a.xp);
        setTopFarms(list.slice(0, 5));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'farm_profiles');
      }
    );

    return () => {
      unsubOwn();
      unsubList();
    };
  }, [currentUser.uid]);

  const lvlInfo = computeLevelState(myFarm?.xp ?? 25);
  const plantedCount = myFarm?.plots.filter((p) => Boolean(p.cropId)).length ?? 0;

  return (
    <div className="space-y-5">
      {/* Central Header */}
      <div className="y2k-chrome-surface rounded-2xl px-5 py-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#3399FF] to-[#0047CC] text-white flex items-center justify-center shadow">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-display font-bold text-[#0B1730]">
              Central de Jogos
            </h1>
            <p className="text-xs text-[#64748B]">
              Experiências exclusivas do clube OS MAIS MAIS com progresso salvo na sua conta
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0066FF]">
          <Y2KStar className="w-4 h-4" />
          <span>1 Jogo Ativo</span>
        </div>
      </div>

      {/* Featured Game Hero Banner: MAIS MAIS FARM */}
      <div className="y2k-chrome-surface rounded-3xl overflow-hidden">
        <div className="relative h-56 sm:h-72 bg-[#0B1D42]">
          <img
            src={farmBannerUrl}
            alt="MAIS MAIS FARM — Pixel art de fazenda futurista Y2K"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#061433]/95 via-[#061433]/45 to-transparent flex flex-col justify-end p-5 sm:p-6 text-white">
            <div className="flex items-end gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-white/80 shadow-xl shrink-0 bg-[#0B1D42]">
                <img
                  src={farmLogoUrl}
                  alt="Logo MAIS MAIS FARM"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#60B2FF]">
                  <Y2KStar className="w-3.5 h-3.5" />
                  <span>Fazenda Pixel Art · Tempo Real</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-balance">
                  MAIS MAIS FARM
                </h2>
              </div>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-[#334155] leading-relaxed max-w-xl">
              Cultive plantações exclusivas em pixel art, cuide de animais animados, construa seu celeiro cromado, forme alianças com amigos ou visite fazendas vizinhas para ganhar ++COINS e subir seu FARM XP.
            </p>
            <button
              type="button"
              onClick={onLaunchMaisMaisFarm}
              className="y2k-glossy-btn px-6 py-3.5 rounded-2xl text-sm font-display font-bold flex items-center justify-center gap-2.5 cursor-pointer shrink-0 min-h-[48px]"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>JOGAR AGORA</span>
            </button>
          </div>

          {/* Player Info + Farm Level & XP Progress */}
          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <MemberAvatar
                  src={currentUser.avatarUrl}
                  name={currentUser.displayName}
                  sizeClass="w-11 h-11"
                />
                <div>
                  <div className="text-sm font-display font-bold text-[#0B1730]">
                    {myFarm ? myFarm.farmName : `Fazenda de ${currentUser.displayName.split(' ')[0]}`}
                  </div>
                  <div className="text-xs font-mono text-[#64748B]">
                    @{currentUser.username} · {myFarm ? `Nível ${lvlInfo.level}` : 'Pronto para iniciar'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                <div className="flex items-center gap-1.5 text-[#0B1730] font-bold">
                  <Coins className="w-4 h-4 text-[#F59E0B]" />
                  <span>{myFarm?.coins ?? 160} ++COINS</span>
                </div>
                <div className="flex items-center gap-1.5 text-[#0047CC] font-bold">
                  <Award className="w-4 h-4 text-[#0066FF]" />
                  <span>{myFarm?.xp ?? 25} FARM XP</span>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#475569] tabular-nums">
                <span>Progresso para o Nível {lvlInfo.level + 1}</span>
                <span>
                  {lvlInfo.xpIntoLevel}/{lvlInfo.xpForNext} XP ({lvlInfo.progressPct}%)
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#0066FF] to-[#38BDF8] transition-all"
                  style={{ width: `${lvlInfo.progressPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2 rounded-xl bg-white border border-[#E2E8F0]">
                <div className="text-sm font-mono font-bold text-[#0B1730] tabular-nums">
                  {plantedCount}/12
                </div>
                <div className="text-[11px] text-[#64748B]">Canteiros ativos</div>
              </div>
              <div className="p-2 rounded-xl bg-white border border-[#E2E8F0]">
                <div className="text-sm font-mono font-bold text-[#0B1730] tabular-nums">
                  {myFarm?.animals.length ?? 1}
                </div>
                <div className="text-[11px] text-[#64748B]">Animais</div>
              </div>
              <div className="p-2 rounded-xl bg-white border border-[#E2E8F0]">
                <div className="text-sm font-mono font-bold text-[#0B1730] tabular-nums">
                  {myFarm?.buildings.length ?? 0}/4
                </div>
                <div className="text-[11px] text-[#64748B]">Construções</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* News, Events & Club Farm Leaderboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="y2k-chrome-surface rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-display font-bold text-[#0B1730]">
            <Sparkles className="w-4 h-4 text-[#0066FF]" />
            <span>Novidades e Eventos</span>
          </div>
          <div className="space-y-2.5 text-xs text-[#334155] leading-relaxed">
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
              <div className="font-bold text-[#0B1730] flex items-center gap-1.5">
                <Sprout className="w-3.5 h-3.5 text-[#0066FF]" />
                Temporada Fruta-Estrela Y2K
              </div>
              <p className="text-[#475569]">
                Desbloqueie no Nível 5 para colher a fruta rara que rende 220 ++COINS por safra.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
              <div className="font-bold text-[#0B1730] flex items-center gap-1.5">
                <Handshake className="w-3.5 h-3.5 text-[#0066FF]" />
                Bônus de Aliança +15%
              </div>
              <p className="text-[#475569]">
                Forme alianças na aba Visitas dentro do jogo para ganhar bônus em todas as colheitas e proteger seus canteiros.
              </p>
            </div>
          </div>
        </div>

        <div className="y2k-chrome-surface rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-display font-bold text-[#0B1730]">
            <Trophy className="w-4 h-4 text-[#0066FF]" />
            <span>Ranking de Fazendeiros</span>
          </div>
          {topFarms.length === 0 ? (
            <p className="text-xs text-[#64748B]">
              Seja o primeiro fazendeiro do clube entrando no MAIS MAIS FARM acima!
            </p>
          ) : (
            <div className="space-y-2">
              {topFarms.map((farm, idx) => (
                <div
                  key={farm.uid}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 text-xs font-mono font-bold text-[#0066FF] tabular-nums">
                      #{idx + 1}
                    </span>
                    <MemberAvatar
                      src={farm.avatarUrl}
                      name={farm.displayName}
                      sizeClass="w-8 h-8"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0B1730] truncate">
                        {farm.farmName}
                      </div>
                      <div className="text-[11px] font-mono text-[#64748B] truncate">
                        @{farm.username}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-[11px] font-mono tabular-nums">
                    <div className="font-bold text-[#0047CC]">Nv. {farm.level}</div>
                    <div className="text-[#64748B]">{farm.xp} XP</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
