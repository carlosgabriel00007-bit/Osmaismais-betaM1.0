import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { UserPublic } from '../../types';
import { getPairId } from '../../utils/image';
import {
  ANIMAL_CATALOG,
  BUILDING_CATALOG,
  computeLevelState,
  CROP_CATALOG,
  createStarterFarmProfile,
  FARM_MISSIONS,
  FLOOR_CATALOG,
  FURNITURE_CATALOG,
  getPlotProgress,
  normalizeHouseInterior,
  WALLPAPER_CATALOG,
} from './catalog';
import { playFarmSfx } from './sound';
import {
  AnimalType,
  BuildingType,
  CropId,
  FarmAllianceDoc,
  FarmEventDoc,
  FarmProfileDoc,
  FloorId,
  FurnitureId,
  WallpaperId,
} from './types';

export function useFarmStore(currentUser: UserPublic) {
  const [myFarm, setMyFarm] = useState<FarmProfileDoc | null>(null);
  const [clubFarms, setClubFarms] = useState<FarmProfileDoc[]>([]);
  const [alliances, setAlliances] = useState<FarmAllianceDoc[]>([]);
  const [incomingEvents, setIncomingEvents] = useState<FarmEventDoc[]>([]);
  const [farmLoaded, setFarmLoaded] = useState(false);
  const [bannerAlert, setBannerAlert] = useState<string | null>(null);

  const creatingRef = useRef(false);
  const applyingEventsRef = useRef(false);
  const myFarmRef = useRef<FarmProfileDoc | null>(null);

  // Listen to player's own farm profile & bootstrap if new
  useEffect(() => {
    const farmRef = doc(db, 'farm_profiles', currentUser.uid);
    const unsub = onSnapshot(
      farmRef,
      async (snap) => {
        if (snap.exists()) {
          const loaded = snap.data() as FarmProfileDoc;
          myFarmRef.current = loaded;
          setMyFarm(loaded);
          setFarmLoaded(true);
        } else if (!creatingRef.current) {
          creatingRef.current = true;
          try {
            const starter = createStarterFarmProfile(currentUser);
            const now = serverTimestamp();
            await setDoc(farmRef, {
              ...starter,
              createdAt: now,
              updatedAt: now,
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `farm_profiles/${currentUser.uid}`);
          } finally {
            creatingRef.current = false;
          }
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `farm_profiles/${currentUser.uid}`);
      }
    );
    return () => unsub();
  }, [currentUser.uid]);

  // Listen to all club farms for visits & leaderboard
  useEffect(() => {
    const q = query(collection(db, 'farm_profiles'), where('level', '>=', 1), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as FarmProfileDoc);
        list.sort((a, b) => b.xp - a.xp);
        setClubFarms(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'farm_profiles')
    );
    return () => unsub();
  }, []);

  // Listen to farm alliances involving currentUser
  useEffect(() => {
    const q = query(
      collection(db, 'farm_alliances'),
      where('users', 'array-contains', currentUser.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setAlliances(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FarmAllianceDoc, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'farm_alliances')
    );
    return () => unsub();
  }, [currentUser.uid]);

  // Listen to incoming farm events (visits, water_help, thefts)
  useEffect(() => {
    const q = query(
      collection(db, 'farm_events'),
      where('targetUid', '==', currentUser.uid),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FarmEventDoc, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setIncomingEvents(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'farm_events')
    );
    return () => unsub();
  }, [currentUser.uid]);

  // Apply unapplied incoming farm events onto own farm atomically
  useEffect(() => {
    if (!myFarm || applyingEventsRef.current) return;
    const unapplied = incomingEvents.filter((e) => !e.applied);
    if (unapplied.length === 0) return;

    applyingEventsRef.current = true;
    (async () => {
      try {
        const nextPlots = [...myFarm.plots];
        const alerts: string[] = [];
        let bonusCoins = 0;
        let bonusXp = 0;

        unapplied.forEach((ev) => {
          if (ev.type === 'water_help') {
            for (let i = 0; i < nextPlots.length; i++) {
              if (nextPlots[i].cropId && !nextPlots[i].watered) {
                nextPlots[i] = { ...nextPlots[i], watered: true };
              }
            }
            alerts.push(`${ev.actorName} regou suas plantações!`);
          } else if (ev.type === 'theft') {
            if (ev.plotIndex >= 0 && ev.plotIndex < nextPlots.length && nextPlots[ev.plotIndex].cropId) {
              nextPlots[ev.plotIndex] = {
                id: nextPlots[ev.plotIndex].id,
                cropId: null,
                plantedAtMs: 0,
                watered: false,
                fertilized: false,
                stolen: true,
              };
            }
            alerts.push(`${ev.actorName} furtou ${ev.cropName || 'uma colheita'} da sua fazenda!`);
          } else if (ev.type === 'gift') {
            const giftAmt = Math.max(0, Math.min(100, Math.round(ev.coinsDelta || 0)));
            bonusCoins += giftAmt;
            bonusXp += 8;
            alerts.push(`${ev.actorName} te deu um presente de +${giftAmt} ++COINS!`);
          } else if (ev.type === 'compliment') {
            bonusXp += 10;
            alerts.push(`${ev.actorName} elogiou a sua fazenda!`);
          }
        });

        const nextXp = myFarm.xp + bonusXp;
        const nextLevel = computeLevelState(nextXp).level;
        const batch = writeBatch(db);
        batch.update(doc(db, 'farm_profiles', currentUser.uid), {
          plots: nextPlots,
          coins: myFarm.coins + bonusCoins,
          xp: nextXp,
          level: nextLevel,
          updatedAt: serverTimestamp(),
        });
        unapplied.forEach((ev) => {
          batch.update(doc(db, 'farm_events', ev.id), { applied: true });
        });
        await batch.commit();

        if (alerts.length > 0) {
          setBannerAlert(alerts[0]);
          playFarmSfx(bonusCoins > 0 ? 'coin' : 'alert');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'farm_events');
      } finally {
        applyingEventsRef.current = false;
      }
    })();
  }, [incomingEvents, myFarm, currentUser.uid]);

  const activeAllyUids = useMemo(
    () =>
      alliances
        .filter((a) => a.status === 'active')
        .map((a) => a.users.find((u) => u !== currentUser.uid) || '')
        .filter(Boolean),
    [alliances, currentUser.uid]
  );

  // Persist farm state update helper
  const commitMyFarmUpdate = useCallback(
    async (mutator: (prev: FarmProfileDoc) => FarmProfileDoc) => {
      const baseFarm = myFarmRef.current || myFarm;
      if (!baseFarm) return null;
      const next = mutator(baseFarm);
      const lvlInfo = computeLevelState(next.xp);
      const prevLvl = computeLevelState(baseFarm.xp).level;
      const normalizedInterior = normalizeHouseInterior(next.houseInterior);
      const finalFarm: FarmProfileDoc = {
        ...next,
        level: lvlInfo.level,
        houseInterior: normalizedInterior,
      };
      myFarmRef.current = finalFarm;
      setMyFarm(finalFarm);

      if (lvlInfo.level > prevLvl) {
        playFarmSfx('level');
        setBannerAlert(`Parabéns! Sua fazenda subiu para o Nível ${lvlInfo.level}!`);
      }

      try {
        await updateDoc(doc(db, 'farm_profiles', currentUser.uid), {
          farmName: finalFarm.farmName,
          coins: finalFarm.coins,
          xp: finalFarm.xp,
          level: finalFarm.level,
          plots: finalFarm.plots,
          animals: finalFarm.animals,
          buildings: finalFarm.buildings,
          inventory: finalFarm.inventory,
          missions: finalFarm.missions,
          stats: {
            ...finalFarm.stats,
            alliancesCount: activeAllyUids.length,
          },
          houseInterior: normalizedInterior,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `farm_profiles/${currentUser.uid}`);
      }
      return finalFarm;
    },
    [myFarm, currentUser.uid, activeAllyUids.length]
  );

  const plantCrop = useCallback(
    async (plotIndex: number, cropId: CropId) => {
      if (!myFarm) return { ok: false, message: 'Carregando fazenda...' };
      const plot = myFarm.plots[plotIndex];
      if (!plot || plot.cropId) return { ok: false, message: 'Este canteiro já está ocupado.' };
      const key = `seed_${cropId}`;
      const qty = myFarm.inventory[key] || 0;
      if (qty <= 0) {
        return { ok: false, message: `Sem sementes de ${CROP_CATALOG[cropId].name}. Compre na Loja!` };
      }

      playFarmSfx('plant');
      await commitMyFarmUpdate((prev) => {
        const plots = [...prev.plots];
        plots[plotIndex] = {
          id: plotIndex,
          cropId,
          plantedAtMs: Date.now(),
          watered: false,
          fertilized: false,
          stolen: false,
        };
        return {
          ...prev,
          plots,
          xp: prev.xp + 4,
          inventory: { ...prev.inventory, [key]: Math.max(0, (prev.inventory[key] || 0) - 1) },
          stats: { ...prev.stats, planted: prev.stats.planted + 1 },
        };
      });
      return { ok: true, message: `${CROP_CATALOG[cropId].name} plantado!` };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const waterPlot = useCallback(
    async (plotIndex: number) => {
      if (!myFarm) return { ok: false, message: '' };
      const plot = myFarm.plots[plotIndex];
      if (!plot || !plot.cropId) return { ok: false, message: 'Plante algo antes de regar.' };
      if (plot.watered) return { ok: false, message: 'Este canteiro já foi regado.' };

      const hasWell = myFarm.buildings.some((b) => b.type === 'well');
      const xpGain = hasWell ? 14 : 6;
      playFarmSfx('water');

      await commitMyFarmUpdate((prev) => {
        const plots = [...prev.plots];
        plots[plotIndex] = { ...plots[plotIndex], watered: true };
        return {
          ...prev,
          plots,
          xp: prev.xp + xpGain,
          stats: { ...prev.stats, watered: prev.stats.watered + 1 },
        };
      });
      return { ok: true, message: `Regado! +${xpGain} XP` };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const fertilizePlot = useCallback(
    async (plotIndex: number) => {
      if (!myFarm) return { ok: false, message: '' };
      const plot = myFarm.plots[plotIndex];
      if (!plot || !plot.cropId) return { ok: false, message: 'Plante algo antes de adubar.' };
      if (plot.fertilized) return { ok: false, message: 'Já está adubado!' };
      if ((myFarm.inventory.fertilizer || 0) <= 0) {
        return { ok: false, message: 'Sem adubo. Compre na Loja!' };
      }
      playFarmSfx('plant');
      await commitMyFarmUpdate((prev) => {
        const plots = [...prev.plots];
        plots[plotIndex] = { ...plots[plotIndex], fertilized: true };
        return {
          ...prev,
          plots,
          xp: prev.xp + 8,
          inventory: {
            ...prev.inventory,
            fertilizer: Math.max(0, (prev.inventory.fertilizer || 0) - 1),
          },
        };
      });
      return { ok: true, message: 'Adubado (+25% velocidade)!' };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const harvestPlot = useCallback(
    async (plotIndex: number) => {
      if (!myFarm) return { ok: false, message: '' };
      const plot = myFarm.plots[plotIndex];
      if (!plot || !plot.cropId) return { ok: false, message: 'Canteiro vazio.' };
      const hasWindmill = myFarm.buildings.some((b) => b.type === 'windmill');
      const progress = getPlotProgress(
        plot.plantedAtMs,
        plot.cropId,
        plot.watered,
        plot.fertilized,
        hasWindmill,
        Date.now()
      );
      if (!progress.ready) {
        return { ok: false, message: `Ainda crescendo (${progress.remainingSec}s restantes).` };
      }

      const def = CROP_CATALOG[plot.cropId];
      const hasBarn = myFarm.buildings.some((b) => b.type === 'barn');
      let coinsGain = def.sellPrice;
      if (hasBarn) coinsGain = Math.round(coinsGain * 1.2);
      if (activeAllyUids.length > 0) coinsGain = Math.round(coinsGain * 1.15);

      playFarmSfx('harvest');
      await commitMyFarmUpdate((prev) => {
        const plots = [...prev.plots];
        plots[plotIndex] = {
          id: plotIndex,
          cropId: null,
          plantedAtMs: 0,
          watered: false,
          fertilized: false,
          stolen: false,
        };
        return {
          ...prev,
          plots,
          coins: prev.coins + coinsGain,
          xp: prev.xp + def.xpReward,
          stats: { ...prev.stats, harvested: prev.stats.harvested + 1 },
        };
      });
      return {
        ok: true,
        message: `+${coinsGain} ++COINS · +${def.xpReward} XP`,
        coinsGain,
        xpGain: def.xpReward,
      };
    },
    [myFarm, activeAllyUids.length, commitMyFarmUpdate]
  );

  const collectAnimal = useCallback(
    async (animalId: string) => {
      if (!myFarm) return { ok: false, message: '' };
      const idx = myFarm.animals.findIndex((a) => a.id === animalId);
      if (idx === -1) return { ok: false, message: 'Animal não encontrado.' };
      const animal = myFarm.animals[idx];
      const def = ANIMAL_CATALOG[animal.type];
      const now = Date.now();
      const elapsed = now - animal.lastCollectedMs;
      if (elapsed < def.produceSeconds * 1000) {
        const wait = Math.ceil((def.produceSeconds * 1000 - elapsed) / 1000);
        return { ok: false, message: `${animal.name} produzindo (${wait}s).` };
      }

      playFarmSfx('coin');
      await commitMyFarmUpdate((prev) => {
        const animals = [...prev.animals];
        animals[idx] = { ...animals[idx], lastCollectedMs: now };
        return {
          ...prev,
          animals,
          xp: prev.xp + def.xpReward,
          inventory: {
            ...prev.inventory,
            [def.productKey]: (prev.inventory[def.productKey] || 0) + 1,
          },
          stats: { ...prev.stats, animalsCollected: prev.stats.animalsCollected + 1 },
        };
      });
      return {
        ok: true,
        message: `Coletou ${def.productName}! +${def.xpReward} XP`,
      };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const sellProduct = useCallback(
    async (productKey: string, qty: number) => {
      if (!myFarm) return { ok: false, message: '' };
      const owned = myFarm.inventory[productKey] || 0;
      const sellQty = Math.min(owned, qty);
      if (sellQty <= 0) return { ok: false, message: 'Nada para vender.' };

      const animalDef = Object.values(ANIMAL_CATALOG).find((a) => a.productKey === productKey);
      if (!animalDef) return { ok: false, message: 'Item inválido.' };

      const hasBarn = myFarm.buildings.some((b) => b.type === 'barn');
      const unitPrice = hasBarn ? Math.round(animalDef.sellPrice * 1.2) : animalDef.sellPrice;
      const total = unitPrice * sellQty;
      playFarmSfx('coin');

      await commitMyFarmUpdate((prev) => ({
        ...prev,
        coins: prev.coins + total,
        inventory: {
          ...prev.inventory,
          [productKey]: Math.max(0, (prev.inventory[productKey] || 0) - sellQty),
        },
      }));
      return { ok: true, message: `Vendeu ${sellQty}x ${animalDef.productName} por +${total} ++COINS!` };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const buySeed = useCallback(
    async (cropId: CropId, qty = 1) => {
      if (!myFarm) return { ok: false, message: '' };
      const def = CROP_CATALOG[cropId];
      if (myFarm.level < def.unlockLevel) {
        return { ok: false, message: `Desbloqueia no Nível ${def.unlockLevel}.` };
      }
      const totalCost = def.seedCost * qty;
      if (myFarm.coins < totalCost) {
        return { ok: false, message: '++COINS insuficientes.' };
      }
      playFarmSfx('coin');
      const key = `seed_${cropId}`;
      await commitMyFarmUpdate((prev) => ({
        ...prev,
        coins: prev.coins - totalCost,
        inventory: {
          ...prev.inventory,
          [key]: (prev.inventory[key] || 0) + qty,
        },
      }));
      return { ok: true, message: `Comprou ${qty}x Semente de ${def.name}!` };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const buyFertilizer = useCallback(
    async (qty = 1) => {
      if (!myFarm) return { ok: false, message: '' };
      const cost = 15 * qty;
      if (myFarm.coins < cost) return { ok: false, message: '++COINS insuficientes.' };
      playFarmSfx('coin');
      await commitMyFarmUpdate((prev) => ({
        ...prev,
        coins: prev.coins - cost,
        inventory: {
          ...prev.inventory,
          fertilizer: (prev.inventory.fertilizer || 0) + qty,
        },
      }));
      return { ok: true, message: `Comprou ${qty}x Adubo Turbo!` };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const buyAnimal = useCallback(
    async (type: AnimalType) => {
      if (!myFarm) return { ok: false, message: '' };
      const def = ANIMAL_CATALOG[type];
      if (myFarm.level < def.unlockLevel) {
        return { ok: false, message: `Desbloqueia no Nível ${def.unlockLevel}.` };
      }
      if (myFarm.animals.length >= 12) {
        return { ok: false, message: 'Cercado lotado (máx. 12 animais).' };
      }
      if (myFarm.coins < def.cost) {
        return { ok: false, message: '++COINS insuficientes.' };
      }
      playFarmSfx('harvest');
      const countOfType = myFarm.animals.filter((a) => a.type === type).length + 1;
      const newAnimal = {
        id: `a_${Date.now().toString(36)}`,
        type,
        name: `${def.name.split(' ')[0]} #${countOfType}`,
        x: 435 + ((myFarm.animals.length * 37) % 130),
        y: 195 + ((myFarm.animals.length * 43) % 120),
        lastCollectedMs: Date.now() - Math.floor((def.produceSeconds * 1000) / 2),
      };
      await commitMyFarmUpdate((prev) => ({
        ...prev,
        coins: prev.coins - def.cost,
        xp: prev.xp + 25,
        animals: [...prev.animals, newAnimal],
      }));
      return { ok: true, message: `${def.name} entrou para o cercado!` };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const buyBuilding = useCallback(
    async (type: BuildingType) => {
      if (!myFarm) return { ok: false, message: '' };
      if (myFarm.buildings.some((b) => b.type === type)) {
        return { ok: false, message: 'Você já possui essa construção.' };
      }
      const def = BUILDING_CATALOG[type];
      if (myFarm.level < def.unlockLevel) {
        return { ok: false, message: `Desbloqueia no Nível ${def.unlockLevel}.` };
      }
      if (myFarm.coins < def.cost) {
        return { ok: false, message: '++COINS insuficientes.' };
      }
      playFarmSfx('level');
      await commitMyFarmUpdate((prev) => ({
        ...prev,
        coins: prev.coins - def.cost,
        xp: prev.xp + 45,
        buildings: [...prev.buildings, { id: `b_${type}`, type, level: 1 }],
      }));
      return { ok: true, message: `${def.name} construído!` };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const claimMission = useCallback(
    async (missionId: string) => {
      if (!myFarm) return { ok: false, message: '' };
      const def = FARM_MISSIONS.find((m) => m.id === missionId);
      if (!def || myFarm.missions[missionId]) return { ok: false, message: '' };
      const currentVal =
        def.statKey === 'alliancesCount'
          ? activeAllyUids.length
          : myFarm.stats[def.statKey] || 0;
      if (currentVal < def.target) return { ok: false, message: 'Missão ainda incompleta.' };

      playFarmSfx('level');
      await commitMyFarmUpdate((prev) => ({
        ...prev,
        coins: prev.coins + def.rewardCoins,
        xp: prev.xp + def.rewardXp,
        missions: { ...prev.missions, [missionId]: true },
      }));
      return {
        ok: true,
        message: `Missão concluída! +${def.rewardCoins} ++COINS · +${def.rewardXp} XP`,
      };
    },
    [myFarm, activeAllyUids.length, commitMyFarmUpdate]
  );

  const helpWaterFriendFarm = useCallback(
    async (targetFarm: FarmProfileDoc) => {
      if (!myFarm || targetFarm.uid === currentUser.uid) {
        return { ok: false, message: 'Ação indisponível.' };
      }
      playFarmSfx('water');
      try {
        const batch = writeBatch(db);
        const now = serverTimestamp();
        batch.set(doc(collection(db, 'farm_events')), {
          targetUid: targetFarm.uid,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'water_help',
          coinsDelta: 18,
          plotIndex: -1,
          cropName: '',
          applied: false,
          createdAt: now,
        });
        batch.set(doc(collection(db, 'notifications')), {
          recipientId: targetFarm.uid,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'system',
          targetId: currentUser.uid,
          previewText: `${currentUser.displayName} ajudou a regar sua fazenda no MAIS MAIS FARM!`,
          read: false,
          createdAt: now,
        });
        await batch.commit();

        await commitMyFarmUpdate((prev) => ({
          ...prev,
          coins: prev.coins + 18,
          xp: prev.xp + 16,
          stats: { ...prev.stats, visitsDone: prev.stats.visitsDone + 1 },
        }));
        return { ok: true, message: `Regou a fazenda de ${targetFarm.displayName}! +18 ++COINS` };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'farm_events');
        return { ok: false, message: 'Erro ao ajudar fazenda.' };
      }
    },
    [myFarm, currentUser, commitMyFarmUpdate]
  );

  const attemptTheftOnFarm = useCallback(
    async (targetFarm: FarmProfileDoc, plotIndex: number) => {
      if (!myFarm || targetFarm.uid === currentUser.uid) {
        return { ok: false, message: 'Ação indisponível.' };
      }
      if (activeAllyUids.includes(targetFarm.uid)) {
        return { ok: false, message: 'Você tem uma Aliança ativa com esta fazenda!' };
      }
      const plot = targetFarm.plots[plotIndex];
      if (!plot || !plot.cropId) {
        return { ok: false, message: 'Escolha um canteiro maduro para furtar.' };
      }
      const hasWindmill = targetFarm.buildings.some((b) => b.type === 'windmill');
      const progress = getPlotProgress(
        plot.plantedAtMs,
        plot.cropId,
        plot.watered,
        plot.fertilized,
        hasWindmill,
        Date.now()
      );
      if (!progress.ready) {
        return { ok: false, message: 'Só é possível furtar plantações maduras!' };
      }

      const hasShield = targetFarm.buildings.some((b) => b.type === 'shield');
      const successChance = hasShield ? 0.25 : 0.85;
      const succeeded = Math.random() < successChance;

      if (!succeeded) {
        playFarmSfx('alert');
        return {
          ok: false,
          message: hasShield
            ? 'Alarme da Torre Anti-Furto disparou! Furto bloqueado.'
            : 'Você foi flagrado antes de colher! Tente outro momento.',
        };
      }

      const cropDef = CROP_CATALOG[plot.cropId];
      const lootCoins = Math.min(100, Math.max(10, Math.round(cropDef.sellPrice * 0.65)));

      playFarmSfx('coin');
      try {
        const batch = writeBatch(db);
        const now = serverTimestamp();
        batch.set(doc(collection(db, 'farm_events')), {
          targetUid: targetFarm.uid,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'theft',
          coinsDelta: lootCoins,
          plotIndex,
          cropName: cropDef.name,
          applied: false,
          createdAt: now,
        });
        batch.set(doc(collection(db, 'notifications')), {
          recipientId: targetFarm.uid,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'system',
          targetId: currentUser.uid,
          previewText: `${currentUser.displayName} furtou ${cropDef.name} da sua fazenda!`,
          read: false,
          createdAt: now,
        });
        await batch.commit();

        await commitMyFarmUpdate((prev) => ({
          ...prev,
          coins: prev.coins + lootCoins,
          xp: prev.xp + 12,
          stats: {
            ...prev.stats,
            visitsDone: prev.stats.visitsDone + 1,
            theftsDone: prev.stats.theftsDone + 1,
          },
        }));

        return { ok: true, message: `Furtou ${cropDef.name}! +${lootCoins} ++COINS` };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'farm_events');
        return { ok: false, message: 'Erro ao registrar furto.' };
      }
    },
    [myFarm, currentUser, activeAllyUids, commitMyFarmUpdate]
  );

  const sendAllianceRequest = useCallback(
    async (targetUid: string) => {
      const pairId = getPairId(currentUser.uid, targetUid);
      try {
        const batch = writeBatch(db);
        const now = serverTimestamp();
        batch.set(doc(db, 'farm_alliances', pairId), {
          users: [currentUser.uid, targetUid].sort(),
          requesterId: currentUser.uid,
          recipientId: targetUid,
          status: 'pending',
          bonusPct: 15,
          createdAt: now,
          updatedAt: now,
        });
        batch.set(doc(collection(db, 'notifications')), {
          recipientId: targetUid,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'system',
          targetId: currentUser.uid,
          previewText: `${currentUser.displayName} propôs uma Aliança no MAIS MAIS FARM!`,
          read: false,
          createdAt: now,
        });
        await batch.commit();
        playFarmSfx('click');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `farm_alliances/${pairId}`);
      }
    },
    [currentUser]
  );

  const acceptAlliance = useCallback(
    async (allianceId: string) => {
      try {
        await updateDoc(doc(db, 'farm_alliances', allianceId), {
          status: 'active',
          updatedAt: serverTimestamp(),
        });
        playFarmSfx('level');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `farm_alliances/${allianceId}`);
      }
    },
    []
  );

  const removeAlliance = useCallback(async (allianceId: string) => {
    try {
      await deleteDoc(doc(db, 'farm_alliances', allianceId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `farm_alliances/${allianceId}`);
    }
  }, []);

  const sendGiftToPlayer = useCallback(
    async (targetUid: string, targetName: string, amount = 15) => {
      if (!myFarm || targetUid === currentUser.uid) {
        return { ok: false, message: 'Ação indisponível.' };
      }
      const giftCoins = Math.max(5, Math.min(100, Math.round(amount)));
      if (myFarm.coins < giftCoins) {
        return { ok: false, message: '++COINS insuficientes para presentear.' };
      }
      playFarmSfx('coin');
      try {
        const batch = writeBatch(db);
        const now = serverTimestamp();
        batch.set(doc(collection(db, 'farm_events')), {
          targetUid,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'gift',
          coinsDelta: giftCoins,
          plotIndex: -1,
          cropName: '',
          applied: false,
          createdAt: now,
        });
        batch.set(doc(collection(db, 'notifications')), {
          recipientId: targetUid,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'star',
          targetId: currentUser.uid,
          previewText: `${currentUser.displayName} te enviou +${giftCoins} ++COINS no MAIS MAIS FARM!`,
          read: false,
          createdAt: now,
        });
        await batch.commit();

        await commitMyFarmUpdate((prev) => ({
          ...prev,
          coins: Math.max(0, prev.coins - giftCoins),
          xp: prev.xp + 12,
        }));
        return { ok: true, message: `Presenteou ${targetName} com +${giftCoins} ++COINS! (+12 XP)` };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'farm_events');
        return { ok: false, message: 'Erro ao enviar presente.' };
      }
    },
    [myFarm, currentUser, commitMyFarmUpdate]
  );

  const sendComplimentToPlayer = useCallback(
    async (targetUid: string, targetName: string) => {
      if (!myFarm || targetUid === currentUser.uid) {
        return { ok: false, message: 'Ação indisponível.' };
      }
      playFarmSfx('sparkle');
      try {
        const batch = writeBatch(db);
        const now = serverTimestamp();
        batch.set(doc(collection(db, 'farm_events')), {
          targetUid,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'compliment',
          coinsDelta: 0,
          plotIndex: -1,
          cropName: '',
          applied: false,
          createdAt: now,
        });
        batch.set(doc(collection(db, 'notifications')), {
          recipientId: targetUid,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorAvatarUrl: currentUser.avatarUrl,
          type: 'star',
          targetId: currentUser.uid,
          previewText: `${currentUser.displayName} elogiou sua fazenda no MAIS MAIS FARM!`,
          read: false,
          createdAt: now,
        });
        await batch.commit();

        await commitMyFarmUpdate((prev) => ({
          ...prev,
          xp: prev.xp + 8,
        }));
        return { ok: true, message: `Você elogiou a fazenda de ${targetName}! (+8 XP)` };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'farm_events');
        return { ok: false, message: 'Erro ao elogiar fazenda.' };
      }
    },
    [myFarm, currentUser, commitMyFarmUpdate]
  );

  const buyOrEquipWallpaper = useCallback(
    async (wallpaperId: WallpaperId) => {
      if (!myFarm) return { ok: false, message: '' };
      const def = WALLPAPER_CATALOG[wallpaperId];
      if (!def) return { ok: false, message: 'Papel de parede inválido.' };

      const interior = normalizeHouseInterior(myFarm.houseInterior);
      const alreadyOwned = interior.ownedWallpapers.includes(wallpaperId);
      if (!alreadyOwned && myFarm.coins < def.cost) {
        return { ok: false, message: '++COINS insuficientes para este papel de parede.' };
      }

      playFarmSfx(alreadyOwned ? 'click' : 'level');
      await commitMyFarmUpdate((prev) => {
        const cur = normalizeHouseInterior(prev.houseInterior);
        const owned = cur.ownedWallpapers.includes(wallpaperId);
        return {
          ...prev,
          coins: owned ? prev.coins : prev.coins - def.cost,
          xp: owned ? prev.xp : prev.xp + (def.isFreeTag ? 15 : 10),
          houseInterior: {
            ...cur,
            wallpaper: wallpaperId,
            ownedWallpapers: owned ? cur.ownedWallpapers : [...cur.ownedWallpapers, wallpaperId],
          },
        };
      });

      return {
        ok: true,
        message: alreadyOwned
          ? `Parede "${def.name}" aplicada!`
          : def.cost === 0
          ? `Resgatou grátis e aplicou: ${def.name}!`
          : `Comprou e aplicou "${def.name}"!`,
      };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const buyOrEquipFloor = useCallback(
    async (floorId: FloorId) => {
      if (!myFarm) return { ok: false, message: '' };
      const def = FLOOR_CATALOG[floorId];
      if (!def) return { ok: false, message: 'Piso inválido.' };

      const interior = normalizeHouseInterior(myFarm.houseInterior);
      const alreadyOwned = interior.ownedFloors.includes(floorId);
      if (!alreadyOwned && myFarm.coins < def.cost) {
        return { ok: false, message: '++COINS insuficientes para este piso.' };
      }

      playFarmSfx(alreadyOwned ? 'click' : 'coin');
      await commitMyFarmUpdate((prev) => {
        const cur = normalizeHouseInterior(prev.houseInterior);
        const owned = cur.ownedFloors.includes(floorId);
        return {
          ...prev,
          coins: owned ? prev.coins : prev.coins - def.cost,
          xp: owned ? prev.xp : prev.xp + 10,
          houseInterior: {
            ...cur,
            floor: floorId,
            ownedFloors: owned ? cur.ownedFloors : [...cur.ownedFloors, floorId],
          },
        };
      });

      return {
        ok: true,
        message: alreadyOwned ? `Piso "${def.name}" aplicado!` : `Comprou e aplicou "${def.name}"!`,
      };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const buyFurniture = useCallback(
    async (itemId: FurnitureId) => {
      if (!myFarm) return { ok: false, message: '' };
      const def = FURNITURE_CATALOG[itemId];
      if (!def) return { ok: false, message: 'Móvel inválido.' };

      const interior = normalizeHouseInterior(myFarm.houseInterior);
      const currentOwned = interior.ownedFurniture[itemId] || 0;
      if (def.cost === 0 && currentOwned >= 3) {
        return { ok: false, message: 'Você já resgatou o limite gratuito (3x) deste item!' };
      }
      if (currentOwned >= 10) {
        return { ok: false, message: 'Limite máximo de 10 unidades por móvel atingido.' };
      }
      if (myFarm.coins < def.cost) {
        return { ok: false, message: '++COINS insuficientes.' };
      }

      playFarmSfx(def.cost === 0 ? 'sparkle' : 'coin');
      await commitMyFarmUpdate((prev) => {
        const cur = normalizeHouseInterior(prev.houseInterior);
        return {
          ...prev,
          coins: prev.coins - def.cost,
          xp: prev.xp + (def.cost === 0 ? 10 : 14),
          houseInterior: {
            ...cur,
            ownedFurniture: {
              ...cur.ownedFurniture,
              [itemId]: (cur.ownedFurniture[itemId] || 0) + 1,
            },
          },
        };
      });

      return {
        ok: true,
        message:
          def.cost === 0
            ? `Resgatou grátis: ${def.name}! Use "Decorar" para posicionar.`
            : `Comprou ${def.name}! Use "Decorar" para colocar na casa.`,
      };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const placeFurniture = useCallback(
    async (itemId: FurnitureId, x: number, y: number) => {
      if (!myFarm) return { ok: false, message: '' };
      const def = FURNITURE_CATALOG[itemId];
      if (!def) return { ok: false, message: 'Móvel inválido.' };

      const interior = normalizeHouseInterior(myFarm.houseInterior);
      const owned = interior.ownedFurniture[itemId] || 0;
      const placedCount = interior.placed.filter((p) => p.itemId === itemId).length;
      if (placedCount >= owned) {
        return { ok: false, message: `Sem ${def.name} disponível no estoque!` };
      }
      if (interior.placed.length >= 40) {
        return { ok: false, message: 'Limite de 40 itens na casa atingido.' };
      }

      const clampedX = Math.max(92, Math.min(548, Math.round(x)));
      const clampedY =
        def.zone === 'wall'
          ? Math.max(76, Math.min(112, Math.round(y)))
          : Math.max(152, Math.min(316, Math.round(y)));

      playFarmSfx('plant');
      await commitMyFarmUpdate((prev) => {
        const cur = normalizeHouseInterior(prev.houseInterior);
        return {
          ...prev,
          houseInterior: {
            ...cur,
            placed: [
              ...cur.placed,
              {
                id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                itemId,
                x: clampedX,
                y: clampedY,
              },
            ],
          },
        };
      });

      return { ok: true, message: `${def.name} posicionado!` };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const movePlacedFurniture = useCallback(
    async (placedId: string, x: number, y: number) => {
      if (!myFarm) return { ok: false, message: '' };
      const interior = normalizeHouseInterior(myFarm.houseInterior);
      const target = interior.placed.find((p) => p.id === placedId);
      if (!target) return { ok: false, message: 'Item não encontrado.' };
      const def = FURNITURE_CATALOG[target.itemId];
      if (!def) return { ok: false, message: 'Item inválido.' };

      const clampedX = Math.max(92, Math.min(548, Math.round(x)));
      const clampedY =
        def.zone === 'wall'
          ? Math.max(76, Math.min(112, Math.round(y)))
          : Math.max(152, Math.min(316, Math.round(y)));

      playFarmSfx('click');
      await commitMyFarmUpdate((prev) => {
        const cur = normalizeHouseInterior(prev.houseInterior);
        return {
          ...prev,
          houseInterior: {
            ...cur,
            placed: cur.placed.map((p) =>
              p.id === placedId ? { ...p, x: clampedX, y: clampedY } : p
            ),
          },
        };
      });

      return { ok: true, message: `${def.name} movido!` };
    },
    [myFarm, commitMyFarmUpdate]
  );

  const removePlacedFurniture = useCallback(
    async (placedId: string) => {
      if (!myFarm) return { ok: false, message: '' };
      playFarmSfx('click');
      await commitMyFarmUpdate((prev) => {
        const cur = normalizeHouseInterior(prev.houseInterior);
        return {
          ...prev,
          houseInterior: {
            ...cur,
            placed: cur.placed.filter((p) => p.id !== placedId),
          },
        };
      });
      return { ok: true, message: 'Móvel guardado na sua bolsa de decoração.' };
    },
    [myFarm, commitMyFarmUpdate]
  );

  return {
    myFarm,
    clubFarms,
    alliances,
    activeAllyUids,
    incomingEvents,
    farmLoaded,
    bannerAlert,
    setBannerAlert,
    plantCrop,
    waterPlot,
    fertilizePlot,
    harvestPlot,
    collectAnimal,
    sellProduct,
    buySeed,
    buyFertilizer,
    buyAnimal,
    buyBuilding,
    claimMission,
    helpWaterFriendFarm,
    attemptTheftOnFarm,
    sendGiftToPlayer,
    sendComplimentToPlayer,
    buyOrEquipWallpaper,
    buyOrEquipFloor,
    buyFurniture,
    placeFurniture,
    movePlacedFurniture,
    removePlacedFurniture,
    sendAllianceRequest,
    acceptAlliance,
    removeAlliance,
  };
}
