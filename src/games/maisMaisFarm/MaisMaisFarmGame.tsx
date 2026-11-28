import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Backpack,
  Building2,
  Coins,
  DoorOpen,
  Droplets,
  Gift,
  Hammer,
  Handshake,
  Hand,
  LogOut,
  Mail,
  Maximize2,
  MessageSquare,
  Minimize2,
  Moon,
  Paintbrush,
  PawPrint,
  Send,
  Shield,
  ShoppingBag,
  Sofa,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Sunset,
  Swords,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { UserPublic } from '../../types';
import {
  ANIMAL_CATALOG,
  BUILDING_CATALOG,
  computeLevelState,
  CROP_CATALOG,
  FARM_MISSIONS,
  FLOOR_CATALOG,
  FURNITURE_CATALOG,
  getPlotProgress,
  normalizeHouseInterior,
  WALLPAPER_CATALOG,
} from './catalog';
import { FurnitureShopModal } from './FurnitureShopModal';
import {
  FLOOR_H,
  FLOOR_Y,
  HOUSE_DOOR_RECT,
  renderHouseInterior,
  ROOM_W,
  ROOM_X,
} from './houseInteriorArt';
import {
  FarmerRenderState,
  FarmParticle,
  getDayCycleInfo,
  getHotspotAt,
  getPlotRect,
  RemoteFarmerRenderState,
  renderFarmWorld,
  WORLD_H,
  WORLD_W,
  WorldHotspotId,
} from './pixelArt';
import { getFarmSoundMuted, playFarmSfx, setFarmSoundMuted } from './sound';
import {
  AnimalType,
  BuildingType,
  CropId,
  FarmEmoteType,
  FarmScene,
  FloatingPopup,
  FurnitureId,
  ToolType,
} from './types';
import { useFarmMultiplayer } from './useFarmMultiplayer';
import { useFarmStore } from './useFarmStore';

interface MaisMaisFarmGameProps {
  currentUser: UserPublic;
  onExitGame: () => void;
}

type ModalPanel =
  | 'shop'
  | 'furniture'
  | 'inventory'
  | 'animals'
  | 'buildings'
  | 'missions'
  | 'social'
  | 'mailbox'
  | null;

type WalkTarget =
  | { kind: 'plot'; index: number; x: number; y: number }
  | { kind: 'animal'; id: string; x: number; y: number }
  | { kind: 'hotspot'; id: WorldHotspotId; x: number; y: number }
  | { kind: 'point'; x: number; y: number }
  | null;

export const MaisMaisFarmGame: React.FC<MaisMaisFarmGameProps> = ({
  currentUser,
  onExitGame,
}) => {
  const {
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
  } = useFarmStore(currentUser);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasBoxRef = useRef<HTMLDivElement | null>(null);

  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const fullscreenSupported =
    typeof document !== 'undefined' && Boolean(document.fullscreenEnabled);

  const [muted, setMuted] = useState<boolean>(() => getFarmSoundMuted());
  const [activeTool, setActiveTool] = useState<ToolType>('hand');
  const [selectedSeed, setSelectedSeed] = useState<CropId>('wheat');
  const [activePanel, setActivePanel] = useState<ModalPanel>(null);
  const [visitingUid, setVisitingUid] = useState<string | null>(null);
  const [scene, setScene] = useState<FarmScene>('exterior');
  const [decorateMode, setDecorateMode] = useState<boolean>(false);
  const [placingItemId, setPlacingItemId] = useState<FurnitureId | null>(null);
  const [selectedPlacedId, setSelectedPlacedId] = useState<string | null>(null);
  const [dialogueMsg, setDialogueMsg] = useState<string | null>(
    'Dica: toque na Casa da Fazenda para entrar, decorar ou pegar o Mural grátis "OS MAIS MAIS"!'
  );

  const [selectedPlotIndex, setSelectedPlotIndex] = useState<number | null>(0);
  const [selectedAnimalId, setSelectedAnimalId] = useState<string | null>(null);
  const [selectedRemoteUid, setSelectedRemoteUid] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>('');
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const farmerRef = useRef<FarmerRenderState>({
    x: 205,
    y: 152,
    facing: 'right',
    moving: false,
    actionTick: 0,
    swingUntilMs: 0,
    activeTool: 'hand',
    name: currentUser.displayName,
  });
  const walkTargetRef = useRef<WalkTarget>(null);
  const keysPressedRef = useRef<Record<string, boolean>>({});
  const dpadDirRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const popupsRef = useRef<FloatingPopup[]>([]);
  const particlesRef = useRef<FarmParticle[]>([]);
  const remoteRenderMapRef = useRef<Map<string, RemoteFarmerRenderState>>(new Map());
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const lastSeenChatCountRef = useRef<number>(0);
  const hoverWorldPosRef = useRef<{ x: number; y: number } | null>(null);
  const worldScaleRef = useRef<{ scale: number; offsetX: number; offsetY: number }>({
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  });

  useEffect(() => {
    farmerRef.current.activeTool = activeTool;
  }, [activeTool]);

  const visitingFarm = useMemo(
    () => (visitingUid ? clubFarms.find((f) => f.uid === visitingUid) || null : null),
    [visitingUid, clubFarms]
  );
  const activeFarm = visitingFarm || myFarm;
  const activeFarmUid = activeFarm?.uid || null;
  const isVisiting = Boolean(visitingFarm && visitingFarm.uid !== currentUser.uid);
  const isAlliedWithVisited = Boolean(visitingFarm && activeAllyUids.includes(visitingFarm.uid));

  const {
    remotePlayers,
    liveRemotePlayersRef,
    chatMessages,
    localSpeech,
    syncLocalMovement,
    sendFarmChatMessage,
    sendFarmEmote,
  } = useFarmMultiplayer(currentUser, activeFarmUid, farmLoaded);

  const localSpeechRef = useRef(localSpeech);
  const syncMovementRef = useRef(syncLocalMovement);
  const activeFarmRef = useRef(activeFarm);
  const selectedRemoteUidRef = useRef(selectedRemoteUid);
  const selectedPlotIndexRef = useRef(selectedPlotIndex);
  const selectedAnimalIdRef = useRef(selectedAnimalId);
  const isVisitingRef = useRef(isVisiting);
  const isAlliedRef = useRef(isAlliedWithVisited);
  const unreadEventsCountRef = useRef(isVisiting ? 0 : incomingEvents.length);
  const sceneRef = useRef<FarmScene>(scene);
  const decorateModeRef = useRef<boolean>(decorateMode);
  const placingItemIdRef = useRef<FurnitureId | null>(placingItemId);
  const selectedPlacedIdRef = useRef<string | null>(selectedPlacedId);
  useEffect(() => {
    localSpeechRef.current = localSpeech;
    syncMovementRef.current = syncLocalMovement;
    activeFarmRef.current = activeFarm;
    selectedRemoteUidRef.current = selectedRemoteUid;
    selectedPlotIndexRef.current = selectedPlotIndex;
    selectedAnimalIdRef.current = selectedAnimalId;
    isVisitingRef.current = isVisiting;
    isAlliedRef.current = isAlliedWithVisited;
    unreadEventsCountRef.current = isVisiting ? 0 : incomingEvents.length;
    sceneRef.current = scene;
    decorateModeRef.current = decorateMode;
    placingItemIdRef.current = placingItemId;
    selectedPlacedIdRef.current = selectedPlacedId;
  }, [
    localSpeech,
    syncLocalMovement,
    activeFarm,
    selectedRemoteUid,
    selectedPlotIndex,
    selectedAnimalId,
    isVisiting,
    isAlliedWithVisited,
    incomingEvents.length,
    scene,
    decorateMode,
    placingItemId,
    selectedPlacedId,
  ]);

  useEffect(() => {
    remoteRenderMapRef.current.clear();
    setSelectedRemoteUid(null);
    setUnreadChatCount(0);
    lastSeenChatCountRef.current = 0;
    setScene('exterior');
    setDecorateMode(false);
    setPlacingItemId(null);
    setSelectedPlacedId(null);
  }, [activeFarmUid]);

  useEffect(() => {
    if (chatOpen) {
      setUnreadChatCount(0);
      lastSeenChatCountRef.current = chatMessages.length;
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
      return;
    }
    if (chatMessages.length > lastSeenChatCountRef.current) {
      const added = chatMessages.slice(lastSeenChatCountRef.current);
      const foreignCount = added.filter((m) => m.senderUid !== currentUser.uid).length;
      if (foreignCount > 0) {
        setUnreadChatCount((prev) => prev + foreignCount);
      }
    }
    lastSeenChatCountRef.current = chatMessages.length;
  }, [chatMessages, chatOpen, currentUser.uid]);

  useEffect(() => {
    if (selectedRemoteUid && !remotePlayers.some((p) => p.uid === selectedRemoteUid)) {
      setSelectedRemoteUid(null);
    }
  }, [remotePlayers, selectedRemoteUid]);

  const showToast = useCallback((msg: string) => {
    if (!msg) return;
    setDialogueMsg(msg);
  }, []);

  useEffect(() => {
    if (!dialogueMsg) return;
    const t = setTimeout(() => setDialogueMsg(null), 3400);
    return () => clearTimeout(t);
  }, [dialogueMsg]);

  useEffect(() => {
    if (!bannerAlert) return;
    const t = setTimeout(() => setBannerAlert(null), 4500);
    return () => clearTimeout(t);
  }, [bannerAlert, setBannerAlert]);

  const addPopup = useCallback((x: number, y: number, text: string, color = '#FEF08A') => {
    popupsRef.current.push({
      id: `${Date.now()}_${Math.random()}`,
      x,
      y,
      text,
      color,
      createdAt: Date.now(),
    });
  }, []);

  const spawnBurst = useCallback(
    (x: number, y: number, palette: string[], count = 10, gravity = 90) => {
      const now = Date.now();
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = 22 + Math.random() * 44;
        particlesRef.current.push({
          id: `${now}_${i}_${Math.random()}`,
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 22,
          size: Math.random() > 0.4 ? 3 : 2,
          color: palette[i % palette.length],
          createdAt: now,
          lifeMs: 520 + Math.random() * 280,
          gravity,
        });
      }
    },
    []
  );

  // Orientation + Fullscreen listeners
  useEffect(() => {
    const onResize = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const toggleFullscreen = async () => {
    if (!fullscreenSupported) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Browser declined fullscreen cleanly
    }
  };

  const handleExit = async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
    onExitGame();
  };

  const interactWithPlot = useCallback(
    async (plotIndex: number) => {
      if (!activeFarm) return;
      const rect = getPlotRect(plotIndex);
      const plot = activeFarm.plots[plotIndex];
      if (!plot) return;

      farmerRef.current.swingUntilMs = Date.now() + 260;

      if (isVisiting && visitingFarm) {
        if (isAlliedWithVisited) {
          const res = await helpWaterFriendFarm(visitingFarm);
          showToast(res.message);
          if (res.ok) {
            addPopup(rect.cx, rect.y, '+18 ++COINS', '#7DD3FC');
            spawnBurst(rect.cx, rect.cy, ['#38BDF8', '#BAE6FD', '#FFFFFF'], 12);
          }
          return;
        }
        const res = await attemptTheftOnFarm(visitingFarm, plotIndex);
        showToast(res.message);
        if (res.ok) {
          addPopup(rect.cx, rect.y, 'Furtado!', '#FACC15');
          spawnBurst(rect.cx, rect.cy, ['#FACC15', '#FEF08A', '#FB923C'], 12);
        }
        return;
      }

      const hasWindmill = activeFarm.buildings.some((b) => b.type === 'windmill');
      if (plot.cropId) {
        const state = getPlotProgress(
          plot.plantedAtMs,
          plot.cropId,
          plot.watered,
          plot.fertilized,
          hasWindmill,
          Date.now()
        );
        if (state.ready) {
          const res = await harvestPlot(plotIndex);
          showToast(res.message);
          if (res.ok) {
            addPopup(rect.cx, rect.y, `+${res.coinsGain} ++COINS`, '#FEF08A');
            spawnBurst(rect.cx, rect.cy, ['#FACC15', '#4ADE80', '#FEF9C3'], 14);
          }
          return;
        }
        if (activeTool === 'fertilizer') {
          const res = await fertilizePlot(plotIndex);
          showToast(res.message);
          if (res.ok) {
            addPopup(rect.cx, rect.y, 'Adubado!', '#FBBF24');
            spawnBurst(rect.cx, rect.cy, ['#FACC15', '#FDE047', '#D97706'], 10);
          }
          return;
        }
        if (!plot.watered || activeTool === 'water') {
          const res = await waterPlot(plotIndex);
          showToast(res.message);
          if (res.ok) {
            addPopup(rect.cx, rect.y, 'Regado!', '#7DD3FC');
            spawnBurst(rect.cx, rect.cy, ['#38BDF8', '#7DD3FC', '#E0F2FE'], 12);
          }
          return;
        }
        showToast(`${CROP_CATALOG[plot.cropId].name}: pronto em ${state.remainingSec}s`);
        return;
      }

      const res = await plantCrop(plotIndex, selectedSeed);
      showToast(res.message);
      if (res.ok) {
        addPopup(rect.cx, rect.y, 'Plantado!', '#86EFAC');
        spawnBurst(rect.cx, rect.cy, ['#92400E', '#B45309', '#86EFAC'], 9);
      }
    },
    [
      activeFarm,
      isVisiting,
      visitingFarm,
      isAlliedWithVisited,
      helpWaterFriendFarm,
      attemptTheftOnFarm,
      activeTool,
      harvestPlot,
      fertilizePlot,
      waterPlot,
      plantCrop,
      selectedSeed,
      showToast,
      addPopup,
      spawnBurst,
    ]
  );

  const interactWithAnimal = useCallback(
    async (animalId: string) => {
      if (isVisiting) {
        showToast('Apenas o dono da fazenda pode coletar os animais!');
        return;
      }
      const animal = activeFarm?.animals.find((a) => a.id === animalId);
      if (!animal) return;
      farmerRef.current.swingUntilMs = Date.now() + 220;
      const res = await collectAnimal(animalId);
      showToast(res.message);
      if (res.ok) {
        addPopup(animal.x, animal.y - 18, '+1 Produto', '#FEF08A');
        spawnBurst(animal.x, animal.y - 8, ['#FB7185', '#FEF08A', '#FFFFFF'], 10, 45);
      }
    },
    [isVisiting, activeFarm, collectAnimal, showToast, addPopup, spawnBurst]
  );

  const enterHouse = useCallback(() => {
    playFarmSfx('open');
    walkTargetRef.current = null;
    farmerRef.current.x = 320;
    farmerRef.current.y = 290;
    farmerRef.current.moving = false;
    setSelectedPlotIndex(null);
    setSelectedAnimalId(null);
    setSelectedRemoteUid(null);
    setScene('house');
    showToast(
      isVisiting
        ? `Você entrou na casa de ${activeFarm?.displayName || 'seu amigo'}!`
        : 'Dentro da sua casa! Abra "Móveis" ou "Decorar" para deixar com a sua cara.'
    );
  }, [isVisiting, activeFarm?.displayName, showToast]);

  const exitHouse = useCallback(() => {
    playFarmSfx('open');
    walkTargetRef.current = null;
    farmerRef.current.x = 115;
    farmerRef.current.y = 152;
    farmerRef.current.moving = false;
    setDecorateMode(false);
    setPlacingItemId(null);
    setSelectedPlacedId(null);
    setSelectedRemoteUid(null);
    setScene('exterior');
  }, []);

  const interactWithHotspot = useCallback(
    (id: WorldHotspotId) => {
      if (id === 'farmhouse') {
        enterHouse();
        return;
      }
      playFarmSfx('open');
      if (id === 'shipping_bin') {
        setActivePanel('inventory');
      } else if (id === 'notice_board') {
        setActivePanel('missions');
      } else if (id === 'mailbox') {
        setActivePanel('mailbox');
      }
    },
    [enterHouse]
  );

  // Refs to latest handlers for 60fps arrival callbacks
  const interactPlotRef = useRef(interactWithPlot);
  const interactAnimalRef = useRef(interactWithAnimal);
  const interactHotspotRef = useRef(interactWithHotspot);
  const exitHouseRef = useRef(exitHouse);
  useEffect(() => {
    interactPlotRef.current = interactWithPlot;
    interactAnimalRef.current = interactWithAnimal;
    interactHotspotRef.current = interactWithHotspot;
    exitHouseRef.current = exitHouse;
  }, [interactWithPlot, interactAnimalRef, interactHotspotRef, interactWithAnimal, interactWithHotspot, exitHouse]);

  const triggerFarmerAction = useCallback(() => {
    if (scene === 'house') {
      if (
        farmerRef.current.x >= HOUSE_DOOR_RECT.x - 10 &&
        farmerRef.current.x <= HOUSE_DOOR_RECT.x + HOUSE_DOOR_RECT.w + 10 &&
        farmerRef.current.y >= HOUSE_DOOR_RECT.y - 24
      ) {
        exitHouse();
      } else if (!isVisiting) {
        setDecorateMode((prev) => !prev);
      }
      return;
    }
    if (selectedAnimalId) {
      interactWithAnimal(selectedAnimalId);
      return;
    }
    if (selectedPlotIndex !== null) {
      interactWithPlot(selectedPlotIndex);
    }
  }, [scene, exitHouse, isVisiting, selectedAnimalId, selectedPlotIndex, interactWithAnimal, interactWithPlot]);

  // Keyboard controls (WASD / Arrows + Space/Enter/E + 1-4 tools + 5-0 seeds + Escape)
  const ownedSeeds = useMemo(
    () =>
      myFarm
        ? (Object.keys(CROP_CATALOG) as CropId[]).filter(
            (id) => (myFarm.inventory[`seed_${id}`] || 0) > 0
          )
        : [],
    [myFarm]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (activePanel) setActivePanel(null);
        else if (selectedRemoteUid) setSelectedRemoteUid(null);
        else if (chatOpen) setChatOpen(false);
        return;
      }
      if (activePanel) return;
      const key = e.key.toLowerCase();
      keysPressedRef.current[key] = true;
      if (e.key === ' ' || e.key === 'Enter' || key === 'e') {
        e.preventDefault();
        triggerFarmerAction();
      } else if (e.key === '1') setActiveTool('hand');
      else if (e.key === '2') setActiveTool('water');
      else if (e.key === '3') setActiveTool('fertilizer');
      else if (e.key === '4') setActiveTool('seed');
      else if (['5', '6', '7', '8', '9', '0'].includes(e.key)) {
        const idx = e.key === '0' ? 5 : Number(e.key) - 5;
        if (ownedSeeds[idx]) {
          setSelectedSeed(ownedSeeds[idx]);
          setActiveTool('seed');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activePanel, selectedRemoteUid, chatOpen, triggerFarmerAction, ownedSeeds]);

  const hasActiveFarm = Boolean(farmLoaded && activeFarm);

  // Main 60fps Canvas Render, Smooth Walk-To-Target, Dead-Reckoning & Particles Loop
  useEffect(() => {
    if (!hasActiveFarm) return;
    let rafId = 0;
    let lastTs = performance.now();

    const loop = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const canvas = canvasRef.current;
      const box = canvasBoxRef.current;
      const farmNow = activeFarmRef.current;
      if (canvas && box && farmNow) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const bw = Math.max(200, box.clientWidth);
        const bh = Math.max(180, box.clientHeight);
        if (canvas.width !== Math.round(bw * dpr) || canvas.height !== Math.round(bh * dpr)) {
          canvas.width = Math.round(bw * dpr);
          canvas.height = Math.round(bh * dpr);
        }

        const keys = keysPressedRef.current;
        let dx = dpadDirRef.current.dx;
        let dy = dpadDirRef.current.dy;
        if (keys['w'] || keys['arrowup']) dy -= 1;
        if (keys['s'] || keys['arrowdown']) dy += 1;
        if (keys['a'] || keys['arrowleft']) dx -= 1;
        if (keys['d'] || keys['arrowright']) dx += 1;

        const farmer = farmerRef.current;
        const currentScene = sceneRef.current;
        const minX = currentScene === 'house' ? ROOM_X + 16 : 58;
        const maxX = currentScene === 'house' ? ROOM_X + ROOM_W - 16 : WORLD_W - 24;
        const minY = currentScene === 'house' ? FLOOR_Y + 18 : 134;
        const maxY = currentScene === 'house' ? FLOOR_Y + FLOOR_H - 6 : WORLD_H - 20;

        let moveVx = 0;
        let moveVy = 0;
        let targetX = farmer.x;
        let targetY = farmer.y;

        if (dx !== 0 || dy !== 0) {
          // Manual control cancels click-to-walk target
          walkTargetRef.current = null;
          const mag = Math.hypot(dx, dy);
          const speed = 158;
          moveVx = (dx / mag) * speed;
          moveVy = (dy / mag) * speed;
          farmer.x = Math.max(minX, Math.min(maxX, farmer.x + moveVx * dt));
          farmer.y = Math.max(minY, Math.min(maxY, farmer.y + moveVy * dt));
          targetX = Math.max(minX, Math.min(maxX, farmer.x + moveVx * 0.25));
          targetY = Math.max(minY, Math.min(maxY, farmer.y + moveVy * 0.25));
          if (dx < 0) farmer.facing = 'left';
          if (dx > 0) farmer.facing = 'right';
          farmer.moving = true;
          farmer.actionTick += 1;

          if (currentScene === 'house') {
            // Walk onto exit doormat to step outside
            if (
              farmer.x >= HOUSE_DOOR_RECT.x &&
              farmer.x <= HOUSE_DOOR_RECT.x + HOUSE_DOOR_RECT.w &&
              farmer.y >= HOUSE_DOOR_RECT.y - 2
            ) {
              exitHouseRef.current();
            }
          } else {
            let bestPlot: number | null = null;
            let bestPlotDist = 48;
            farmNow.plots.forEach((_, idx) => {
              const r = getPlotRect(idx);
              const dist = Math.hypot(farmer.x - r.cx, farmer.y - r.cy);
              if (dist < bestPlotDist) {
                bestPlotDist = dist;
                bestPlot = idx;
              }
            });

            let bestAnimal: string | null = null;
            let bestAnimalDist = 44;
            farmNow.animals.forEach((a) => {
              const dist = Math.hypot(farmer.x - a.x, farmer.y - a.y);
              if (dist < bestAnimalDist) {
                bestAnimalDist = dist;
                bestAnimal = a.id;
              }
            });

            if (bestAnimal && bestAnimalDist < bestPlotDist) {
              if (selectedAnimalIdRef.current !== bestAnimal) {
                selectedAnimalIdRef.current = bestAnimal;
                setSelectedAnimalId(bestAnimal);
              }
              if (selectedPlotIndexRef.current !== null) {
                selectedPlotIndexRef.current = null;
                setSelectedPlotIndex(null);
              }
            } else if (bestPlot !== null) {
              if (selectedPlotIndexRef.current !== bestPlot) {
                selectedPlotIndexRef.current = bestPlot;
                setSelectedPlotIndex(bestPlot);
              }
              if (selectedAnimalIdRef.current !== null) {
                selectedAnimalIdRef.current = null;
                setSelectedAnimalId(null);
              }
            }
          }
        } else if (walkTargetRef.current) {
          const wt = walkTargetRef.current;
          const tdx = wt.x - farmer.x;
          const tdy = wt.y - farmer.y;
          const dist = Math.hypot(tdx, tdy);
          const speed = 195;

          if (dist <= 6) {
            farmer.x = wt.x;
            farmer.y = wt.y;
            farmer.moving = false;
            targetX = wt.x;
            targetY = wt.y;
            walkTargetRef.current = null;
            if (wt.kind === 'plot') {
              void interactPlotRef.current(wt.index);
            } else if (wt.kind === 'animal') {
              void interactAnimalRef.current(wt.id);
            } else if (wt.kind === 'hotspot') {
              interactHotspotRef.current(wt.id);
            } else if (currentScene === 'house' && wt.y >= HOUSE_DOOR_RECT.y - 12 && Math.abs(wt.x - HOUSE_DOOR_RECT.cx) <= 40) {
              exitHouseRef.current();
            }
          } else {
            moveVx = (tdx / dist) * speed;
            moveVy = (tdy / dist) * speed;
            targetX = wt.x;
            targetY = wt.y;
            farmer.x += moveVx * dt;
            farmer.y += moveVy * dt;
            if (Math.abs(tdx) > 1) farmer.facing = tdx >= 0 ? 'right' : 'left';
            farmer.moving = true;
            farmer.actionTick += 1;
          }
        } else {
          farmer.moving = false;
        }

        const nowMs = Date.now();
        farmer.emote = localSpeechRef.current.emote;
        farmer.emoteAtMs = localSpeechRef.current.emoteAtMs;
        farmer.lastMessage = localSpeechRef.current.lastMessage;
        farmer.lastMessageAtMs = localSpeechRef.current.lastMessageAtMs;
        syncMovementRef.current(
          farmer.x,
          farmer.y,
          farmer.facing,
          farmer.moving,
          targetX,
          targetY,
          moveVx,
          moveVy,
          currentScene
        );

        // Real-time Dead-Reckoning + Target Prediction for online remote players in the same scene
        const rMap = remoteRenderMapRef.current;
        const activeRemoteUids = new Set<string>();
        for (const rp of liveRemotePlayersRef.current) {
          if ((rp.scene || 'exterior') !== currentScene) continue;
          activeRemoteUids.add(rp.uid);
          const existing = rMap.get(rp.uid);
          const isHost = rp.uid === farmNow.uid;
          const elapsedSincePacket = Math.min(0.4, Math.max(0, (nowMs - rp.receivedAtMs) / 1000));
          const rvx = rp.vx ?? 0;
          const rvy = rp.vy ?? 0;

          // Estimate where remote player actually is right now!
          let predictedX = rp.x;
          let predictedY = rp.y;
          if (rp.moving) {
            if (rvx !== 0 || rvy !== 0) {
              predictedX = Math.max(minX, Math.min(maxX, rp.x + rvx * elapsedSincePacket));
              predictedY = Math.max(minY, Math.min(maxY, rp.y + rvy * elapsedSincePacket));
            } else if (rp.tx !== undefined && rp.ty !== undefined) {
              const tdx = rp.tx - rp.x;
              const tdy = rp.ty - rp.y;
              const tdist = Math.hypot(tdx, tdy);
              if (tdist > 2) {
                const stepDist = Math.min(tdist, 195 * elapsedSincePacket);
                predictedX = rp.x + (tdx / tdist) * stepDist;
                predictedY = rp.y + (tdy / tdist) * stepDist;
              }
            }
          }

          if (!existing) {
            rMap.set(rp.uid, {
              uid: rp.uid,
              x: predictedX,
              y: predictedY,
              facing: rp.facing,
              moving: rp.moving,
              actionTick: 0,
              name: rp.displayName,
              isHost,
              emote: rp.emote || '',
              emoteAtMs: rp.emoteAtMs || 0,
              lastMessage: rp.lastMessage || '',
              lastMessageAtMs: rp.lastMessageAtMs || 0,
            });
          } else {
            if (rp.moving) {
              if (rvx !== 0 || rvy !== 0) {
                existing.x = Math.max(minX, Math.min(maxX, existing.x + rvx * dt));
                existing.y = Math.max(minY, Math.min(maxY, existing.y + rvy * dt));
              } else if (rp.tx !== undefined && rp.ty !== undefined) {
                const tdx = rp.tx - existing.x;
                const tdy = rp.ty - existing.y;
                const tdist = Math.hypot(tdx, tdy);
                if (tdist > 4) {
                  const step = Math.min(tdist, 195 * dt);
                  existing.x += (tdx / tdist) * step;
                  existing.y += (tdy / tdist) * step;
                }
              }
            }

            const errX = predictedX - existing.x;
            const errY = predictedY - existing.y;
            const errDist = Math.hypot(errX, errY);
            if (errDist > 120) {
              existing.x = predictedX;
              existing.y = predictedY;
            } else {
              const correctionAlpha = rp.moving ? Math.min(1, dt * 10) : Math.min(1, dt * 22);
              existing.x += errX * correctionAlpha;
              existing.y += errY * correctionAlpha;
              if (!rp.moving && errDist < 0.8) {
                existing.x = predictedX;
                existing.y = predictedY;
              }
            }

            existing.facing = rp.facing;
            existing.moving = rp.moving || errDist > 1.2;
            if (existing.moving) existing.actionTick += 1;
            existing.name = rp.displayName;
            existing.isHost = isHost;
            existing.emote = rp.emote || '';
            existing.emoteAtMs = rp.emoteAtMs || 0;
            existing.lastMessage = rp.lastMessage || '';
            existing.lastMessageAtMs = rp.lastMessageAtMs || 0;
          }
        }
        for (const uid of Array.from(rMap.keys())) {
          if (!activeRemoteUids.has(uid)) rMap.delete(uid);
        }

        popupsRef.current = popupsRef.current.filter((p) => nowMs - p.createdAt < 1150);
        particlesRef.current = particlesRef.current.filter(
          (pt) => nowMs - pt.createdAt < pt.lifeMs
        );

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = currentScene === 'house' ? '#1E1108' : '#4B9B3F';
          ctx.fillRect(0, 0, bw, bh);

          const scale = Math.min(bw / WORLD_W, bh / WORLD_H);
          const offsetX = (bw - WORLD_W * scale) / 2;
          const offsetY = (bh - WORLD_H * scale) / 2;
          worldScaleRef.current = { scale, offsetX, offsetY };

          ctx.save();
          ctx.translate(offsetX, offsetY);
          ctx.scale(scale, scale);

          if (currentScene === 'house') {
            renderHouseInterior(ctx, {
              interior: normalizeHouseInterior(farmNow.houseInterior),
              farmName: farmNow.farmName,
              farmer: farmerRef.current,
              remotePlayers: Array.from(rMap.values()),
              selectedRemoteUid: selectedRemoteUidRef.current,
              decorateMode: decorateModeRef.current && !isVisitingRef.current,
              placingItemId: placingItemIdRef.current,
              selectedPlacedId: selectedPlacedIdRef.current,
              hoverWorldPos: hoverWorldPosRef.current,
              popups: popupsRef.current,
              particles: particlesRef.current,
              nowMs,
            });
          } else {
            renderFarmWorld(ctx, {
              plots: farmNow.plots,
              animals: farmNow.animals,
              buildings: farmNow.buildings,
              farmer: farmerRef.current,
              remotePlayers: Array.from(rMap.values()),
              selectedRemoteUid: selectedRemoteUidRef.current,
              selectedPlotIndex: selectedPlotIndexRef.current,
              selectedAnimalId: selectedAnimalIdRef.current,
              popups: popupsRef.current,
              particles: particlesRef.current,
              nowMs,
              isVisiting: isVisitingRef.current,
              hasAllianceWithHost: isAlliedRef.current,
              unreadEventsCount: unreadEventsCountRef.current,
            });
          }
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [hasActiveFarm]);

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || scene !== 'house' || !decorateMode) {
      hoverWorldPosRef.current = null;
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    const { scale, offsetX, offsetY } = worldScaleRef.current;
    hoverWorldPosRef.current = {
      x: (e.clientX - rect.left - offsetX) / scale,
      y: (e.clientY - rect.top - offsetY) / scale,
    };
  };

  // Direct pointer/touch interaction on Canvas -> decorate, tap players, animals, plots, or walk smoothly!
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeFarm || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const { scale, offsetX, offsetY } = worldScaleRef.current;
    const wx = (e.clientX - rect.left - offsetX) / scale;
    const wy = (e.clientY - rect.top - offsetY) / scale;

    if (scene === 'house') {
      // Decorator Mode inside own house
      if (decorateMode && !isVisiting) {
        const snapX = Math.round(wx / 12) * 12;
        const snapY = Math.round(wy / 12) * 12;
        const interior = normalizeHouseInterior(activeFarm.houseInterior);

        if (placingItemId) {
          void placeFurniture(placingItemId, snapX, snapY).then((res) => {
            showToast(res.message);
            if (res.ok) {
              spawnBurst(snapX, snapY, ['#FEF08A', '#38BDF8', '#4ADE80'], 10, 40);
              const owned = interior.ownedFurniture[placingItemId] || 0;
              const alreadyPlaced = interior.placed.filter((p) => p.itemId === placingItemId).length;
              if (alreadyPlaced + 1 >= owned) {
                setPlacingItemId(null);
              }
            }
          });
          return;
        }

        // Check if user tapped an existing placed item (floor/wall first, then rugs)
        const hitPlaced = [...interior.placed]
          .reverse()
          .find((p) => {
            const def = FURNITURE_CATALOG[p.itemId];
            if (!def) return false;
            return Math.abs(wx - p.x) <= def.w / 2 + 6 && Math.abs(wy - p.y) <= def.h / 2 + 6;
          });

        if (hitPlaced) {
          playFarmSfx('click');
          setSelectedPlacedId(hitPlaced.id === selectedPlacedId ? null : hitPlaced.id);
          return;
        }

        if (selectedPlacedId) {
          void movePlacedFurniture(selectedPlacedId, snapX, snapY).then((res) => {
            showToast(res.message);
            if (res.ok) {
              spawnBurst(snapX, snapY, ['#FEF08A', '#38BDF8'], 8, 35);
              setSelectedPlacedId(null);
            }
          });
          return;
        }
        return;
      }

      // Check live remote players inside the house
      for (const remote of remoteRenderMapRef.current.values()) {
        if (Math.hypot(wx - remote.x, wy - (remote.y - 4)) <= 24) {
          playFarmSfx('click');
          setSelectedRemoteUid(remote.uid);
          return;
        }
      }
      setSelectedRemoteUid(null);

      // Check Exit Doormat
      if (
        wx >= HOUSE_DOOR_RECT.x - 6 &&
        wx <= HOUSE_DOOR_RECT.x + HOUSE_DOOR_RECT.w + 6 &&
        wy >= HOUSE_DOOR_RECT.y - 8 &&
        wy <= HOUSE_DOOR_RECT.y + HOUSE_DOOR_RECT.h + 10
      ) {
        if (Math.hypot(farmerRef.current.x - HOUSE_DOOR_RECT.cx, farmerRef.current.y - HOUSE_DOOR_RECT.cy) <= 32) {
          exitHouse();
        } else {
          walkTargetRef.current = { kind: 'point', x: HOUSE_DOOR_RECT.cx, y: HOUSE_DOOR_RECT.cy - 6 };
        }
        return;
      }

      // Walk smoothly inside the room floor
      walkTargetRef.current = {
        kind: 'point',
        x: Math.max(ROOM_X + 16, Math.min(ROOM_X + ROOM_W - 16, wx)),
        y: Math.max(FLOOR_Y + 18, Math.min(FLOOR_Y + FLOOR_H - 6, wy)),
      };
      return;
    }

    // 0. Check live remote players on the farm
    for (const remote of remoteRenderMapRef.current.values()) {
      if (Math.hypot(wx - remote.x, wy - (remote.y - 4)) <= 24) {
        playFarmSfx('click');
        setSelectedRemoteUid(remote.uid);
        setSelectedAnimalId(null);
        setSelectedPlotIndex(null);
        return;
      }
    }
    setSelectedRemoteUid(null);

    // 1. Check animals in pasture
    for (const animal of activeFarm.animals) {
      if (Math.hypot(wx - animal.x, wy - animal.y) <= 28) {
        setSelectedAnimalId(animal.id);
        setSelectedPlotIndex(null);
        const targetX = Math.max(415, animal.x - 18);
        const targetY = animal.y + 8;
        if (Math.hypot(farmerRef.current.x - targetX, farmerRef.current.y - targetY) <= 28) {
          interactWithAnimal(animal.id);
        } else {
          walkTargetRef.current = { kind: 'animal', id: animal.id, x: targetX, y: targetY };
        }
        return;
      }
    }

    // 2. Check farm plots
    for (let i = 0; i < activeFarm.plots.length; i++) {
      const pr = getPlotRect(i);
      if (wx >= pr.x - 4 && wx <= pr.x + pr.w + 4 && wy >= pr.y - 4 && wy <= pr.y + pr.h + 4) {
        setSelectedPlotIndex(i);
        setSelectedAnimalId(null);
        const targetX = pr.cx;
        const targetY = pr.cy + 14;
        if (Math.hypot(farmerRef.current.x - targetX, farmerRef.current.y - targetY) <= 36) {
          interactWithPlot(i);
        } else {
          walkTargetRef.current = { kind: 'plot', index: i, x: targetX, y: targetY };
        }
        return;
      }
    }

    // 3. Check courtyard hotspots (Farmhouse works even while visiting so you can tour a friend's interior!)
    const hs = getHotspotAt(wx, wy);
    if (hs && (!isVisiting || hs.id === 'farmhouse')) {
      if (Math.hypot(farmerRef.current.x - hs.walkX, farmerRef.current.y - hs.walkY) <= 34) {
        interactWithHotspot(hs.id);
      } else {
        walkTargetRef.current = { kind: 'hotspot', id: hs.id, x: hs.walkX, y: hs.walkY };
      }
      return;
    }

    // 4. Otherwise walk smoothly to tapped meadow location
    walkTargetRef.current = {
      kind: 'point',
      x: Math.max(58, Math.min(WORLD_W - 24, wx)),
      y: Math.max(134, Math.min(WORLD_H - 20, wy)),
    };
  };

  const selectedRemotePlayer = useMemo(
    () => (selectedRemoteUid ? remotePlayers.find((p) => p.uid === selectedRemoteUid) || null : null),
    [selectedRemoteUid, remotePlayers]
  );

  const selectedRemoteAlliance = useMemo(
    () =>
      selectedRemotePlayer
        ? alliances.find((a) => a.users.includes(selectedRemotePlayer.uid)) || null
        : null,
    [selectedRemotePlayer, alliances]
  );

  if (!farmLoaded || !myFarm || !activeFarm) {
    return (
      <div className="fixed inset-0 z-50 bg-[#2C180B] text-[#FFF5DC] flex items-center justify-center p-6">
        <div className="rounded-2xl bg-[#5C3317] border-4 border-[#F59E0B] px-8 py-6 text-center space-y-2 shadow-2xl">
          <Sprout className="w-8 h-8 text-[#FDE047] mx-auto animate-bounce" />
          <p className="font-display font-bold text-base">Preparando o Vale MAIS MAIS...</p>
        </div>
      </div>
    );
  }

  const levelState = computeLevelState(myFarm.xp);
  const dayInfo = getDayCycleInfo(nowTick);

  const selectedPlot = selectedPlotIndex !== null ? activeFarm.plots[selectedPlotIndex] : null;
  const hasWindmill = activeFarm.buildings.some((b) => b.type === 'windmill');
  const selectedPlotStatus =
    selectedPlot && selectedPlot.cropId
      ? getPlotProgress(
          selectedPlot.plantedAtMs,
          selectedPlot.cropId,
          selectedPlot.watered,
          selectedPlot.fertilized,
          hasWindmill,
          nowTick
        )
      : null;

  let primaryActionLabel = 'Interagir';
  if (isVisiting) {
    primaryActionLabel = isAlliedWithVisited ? 'Regar Aliado' : 'Furtar';
  } else if (selectedAnimalId) {
    primaryActionLabel = 'Coletar';
  } else if (selectedPlotStatus) {
    primaryActionLabel = selectedPlotStatus.ready
      ? 'Colher!'
      : !selectedPlot?.watered
      ? 'Regar'
      : 'Adubar';
  } else if (selectedPlotIndex !== null) {
    primaryActionLabel = `Plantar ${CROP_CATALOG[selectedSeed].name.split(' ')[0]}`;
  }

  const setDpad = (dx: number, dy: number) => {
    dpadDirRef.current = { dx, dy };
  };

  const pendingAlliancesCount = alliances.filter(
    (a) => a.status === 'pending' && a.recipientId === currentUser.uid
  ).length;

  const triggerEmote = (emote: FarmEmoteType, emojiChar: string, labelText?: string) => {
    spawnBurst(farmerRef.current.x, farmerRef.current.y - 16, ['#FEF08A', '#FB7185', '#38BDF8'], 8, 30);
    addPopup(farmerRef.current.x, farmerRef.current.y - 24, emojiChar, '#FEF08A');
    void sendFarmEmote(emote, labelText);
  };

  const handleSendChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const msg = chatInput;
    setChatInput('');
    await sendFarmChatMessage(msg, 'chat');
  };

  const navButtons: Array<{
    key: ModalPanel;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { key: 'shop', label: 'Loja', icon: <ShoppingBag className="w-4 h-4" /> },
    { key: 'furniture', label: 'Móveis', icon: <Sofa className="w-4 h-4" /> },
    { key: 'inventory', label: 'Bolsa', icon: <Backpack className="w-4 h-4" /> },
    { key: 'animals', label: 'Animais', icon: <PawPrint className="w-4 h-4" /> },
    { key: 'buildings', label: 'Construir', icon: <Building2 className="w-4 h-4" /> },
    { key: 'missions', label: 'Missões', icon: <Award className="w-4 h-4" /> },
    {
      key: 'social',
      label: 'Visitas',
      icon: <Users className="w-4 h-4" />,
      badge: pendingAlliancesCount,
    },
    {
      key: 'mailbox',
      label: 'Correio',
      icon: <Mail className="w-4 h-4" />,
      badge: incomingEvents.length,
    },
  ];

  const myInterior = normalizeHouseInterior(myFarm.houseInterior);
  const availableFurnitureToPlace = (Object.keys(FURNITURE_CATALOG) as FurnitureId[])
    .map((fid) => {
      const owned = myInterior.ownedFurniture[fid] || 0;
      const placedCount = myInterior.placed.filter((p) => p.itemId === fid).length;
      return { def: FURNITURE_CATALOG[fid], available: Math.max(0, owned - placedCount) };
    })
    .filter((entry) => entry.available > 0);
  const selectedPlacedItem = selectedPlacedId
    ? myInterior.placed.find((p) => p.id === selectedPlacedId) || null
    : null;

  const toolsList: Array<{ id: ToolType; label: string; keyHint: string; icon: React.ReactNode }> = [
    { id: 'hand', label: 'Mão', keyHint: '1', icon: <Hand className="w-4 h-4" /> },
    { id: 'water', label: 'Regador', keyHint: '2', icon: <Droplets className="w-4 h-4" /> },
    {
      id: 'fertilizer',
      label: `Adubo (${myFarm.inventory.fertilizer || 0})`,
      keyHint: '3',
      icon: <Sparkles className="w-4 h-4" />,
    },
    { id: 'seed', label: 'Plantar', keyHint: '4', icon: <Sprout className="w-4 h-4" /> },
  ];

  const quickEmotes: Array<{ id: FarmEmoteType; icon: string; title: string }> = [
    { id: 'wave', icon: '👋', title: 'Acenar' },
    { id: 'heart', icon: '❤️', title: 'Coração' },
    { id: 'star', icon: '⭐', title: 'Estrela' },
    { id: 'clap', icon: '👏', title: 'Aplaudir' },
  ];

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-50 w-screen h-[100dvh] bg-[#2D180A] text-[#FFF5DC] flex flex-col overflow-hidden select-none"
    >
      {/* Stardew Wooden & Parchment Top HUD Bar */}
      <header className="shrink-0 bg-gradient-to-b from-[#7C441E] to-[#582E12] border-b-2 border-[#3A1B08] px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 flex-wrap shadow-md">
        {/* Left: Farmer Badge + Level/XP + Gold Pouch */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-2 bg-[#F8E2B4] text-[#451A03] border-2 border-[#3A1B08] rounded-xl px-2.5 py-1 shadow-inner">
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.displayName}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-lg object-cover border border-[#854D27] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-display font-bold truncate max-w-[130px] sm:max-w-[190px]">
                {isVisiting ? `Visitando: ${activeFarm.farmName}` : myFarm.farmName}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold text-[#78350F] tabular-nums">
                <span>Nv.{levelState.level}</span>
                <span className="w-12 h-1.5 rounded-full bg-[#D9B98B] overflow-hidden inline-block">
                  <span
                    className="block h-full bg-[#16A34A]"
                    style={{ width: `${levelState.progressPct}%` }}
                  />
                </span>
                <span>{levelState.xpIntoLevel}/{levelState.xpForNext}</span>
              </div>
            </div>
          </div>

          {/* Stardew Gold Pouch (++COINS) */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#3A1B08] border-2 border-[#D99B52] text-xs font-mono font-bold text-[#FDE047] tabular-nums shadow-inner">
            <Coins className="w-4 h-4 text-[#FACC15]" />
            <span>{myFarm.coins}</span>
            <span className="text-[10px] text-[#FCD34D] hidden sm:inline">++COINS</span>
          </div>
        </div>

        {/* Right: Stardew Clock/Phase + Utility Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Stardew Day-Phase Clock */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F8E2B4] text-[#451A03] border-2 border-[#3A1B08] text-xs font-mono font-bold tabular-nums">
            {dayInfo.phase === 'night' ? (
              <Moon className="w-3.5 h-3.5 text-[#1E3A8A]" />
            ) : dayInfo.phase === 'sunset' ? (
              <Sunset className="w-3.5 h-3.5 text-[#EA580C]" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-[#D97706]" />
            )}
            <span className="hidden sm:inline">{dayInfo.label}</span>
            <span>{dayInfo.clockText}</span>
          </div>

          {isVisiting && (
            <button
              type="button"
              onClick={() => {
                setVisitingUid(null);
                showToast('De volta à sua fazenda!');
              }}
              className="px-3 py-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border-2 border-[#14532D] text-white text-xs font-bold cursor-pointer min-h-[36px]"
            >
              Minha Fazenda
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setFarmSoundMuted(next);
            }}
            className="w-9 h-9 rounded-xl bg-[#3A1B08]/70 hover:bg-[#3A1B08] border border-[#D99B52]/50 flex items-center justify-center cursor-pointer"
            aria-label={muted ? 'Ativar som' : 'Silenciar som'}
            title={muted ? 'Ativar som' : 'Silenciar som'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {fullscreenSupported && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-9 h-9 rounded-xl bg-[#3A1B08]/70 hover:bg-[#3A1B08] border border-[#D99B52]/50 flex items-center justify-center cursor-pointer"
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleExit}
            className="px-3 py-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#DC2626] border-2 border-[#7F1D1D] text-white text-xs font-bold flex items-center gap-1 cursor-pointer min-h-[36px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </header>

      {/* Main Responsive Playfield */}
      <div className={`flex-1 min-h-0 flex ${isPortrait ? 'flex-col' : 'flex-row'}`}>
        {/* Full Pixel-Art Valley Viewport */}
        <div
          ref={canvasBoxRef}
          className={`flex-1 min-w-0 min-h-0 relative overflow-hidden ${
            scene === 'house' ? 'bg-[#1E1108]' : 'bg-[#4B9B3F]'
          }`}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            className="w-full h-full block touch-none cursor-pointer"
          />

          {/* Online Players Strip + House Controls + Quick Emotes + Live Chat Button */}
          <div className="absolute top-2.5 left-2.5 z-20 flex flex-col items-start gap-1.5 max-w-[78%] sm:max-w-[65%]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="px-2.5 py-1 rounded-xl bg-[#3A1B08]/90 border-2 border-[#D99B52] text-[11px] font-bold text-[#FEF08A] flex items-center gap-1.5 shadow">
                <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse" />
                <span>Online ({1 + remotePlayers.length})</span>
              </div>

              {scene === 'house' ? (
                <>
                  <button
                    type="button"
                    onClick={exitHouse}
                    className="px-2.5 py-1 rounded-xl bg-[#B91C1C] hover:bg-[#DC2626] border-2 border-[#7F1D1D] text-white text-xs font-bold flex items-center gap-1 shadow cursor-pointer"
                  >
                    <DoorOpen className="w-3.5 h-3.5" />
                    <span>Sair da Casa</span>
                  </button>
                  {!isVisiting && (
                    <button
                      type="button"
                      onClick={() => {
                        playFarmSfx('click');
                        setDecorateMode((prev) => !prev);
                        setPlacingItemId(null);
                        setSelectedPlacedId(null);
                      }}
                      className={`px-2.5 py-1 rounded-xl border-2 text-xs font-bold flex items-center gap-1 shadow cursor-pointer ${
                        decorateMode
                          ? 'bg-[#16A34A] border-[#14532D] text-white'
                          : 'bg-[#FACC15] hover:bg-[#FDE047] border-[#78350F] text-[#451A03]'
                      }`}
                    >
                      <Paintbrush className="w-3.5 h-3.5" />
                      <span>{decorateMode ? 'Concluir' : 'Decorar'}</span>
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={enterHouse}
                  className="px-2.5 py-1 rounded-xl bg-[#D97706] hover:bg-[#B45309] border-2 border-[#451A03] text-white text-xs font-bold flex items-center gap-1 shadow cursor-pointer"
                >
                  <DoorOpen className="w-3.5 h-3.5" />
                  <span>{isVisiting ? 'Ver Casa' : 'Entrar na Casa'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  playFarmSfx('open');
                  setChatOpen((prev) => !prev);
                }}
                className={`relative px-2.5 py-1 rounded-xl border-2 text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer ${
                  chatOpen
                    ? 'bg-[#FFF5DC] border-[#FACC15] text-[#451A03]'
                    : 'bg-[#F8E2B4]/95 hover:bg-[#FFFBEB] border-[#5C3317] text-[#451A03]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#854D27]" />
                <span>Chat</span>
                {unreadChatCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#DC2626] text-white text-[10px] font-mono">
                    {unreadChatCount}
                  </span>
                )}
              </button>

              <div className="flex items-center gap-1 bg-[#3A1B08]/80 border border-[#D99B52]/60 rounded-xl px-1.5 py-0.5 shadow">
                {quickEmotes.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    title={em.title}
                    onClick={() => triggerEmote(em.id, em.icon)}
                    className="w-6 h-6 rounded-lg hover:bg-[#7C441E] active:scale-90 text-xs flex items-center justify-center cursor-pointer"
                  >
                    {em.icon}
                  </button>
                ))}
              </div>
            </div>

            {/* Clickable friend avatars currently on the farm */}
            {remotePlayers.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {remotePlayers.map((rp) => {
                  const isHost = rp.uid === activeFarm.uid;
                  const active = selectedRemoteUid === rp.uid;
                  const inHouse = (rp.scene || 'exterior') === 'house';
                  return (
                    <button
                      key={rp.uid}
                      type="button"
                      onClick={() => {
                        playFarmSfx('click');
                        setSelectedRemoteUid(active ? null : rp.uid);
                      }}
                      className={`px-2 py-1 rounded-xl border-2 text-[11px] font-bold flex items-center gap-1.5 shadow cursor-pointer ${
                        active
                          ? 'bg-[#FEF08A] border-[#16A34A] text-[#14532D]'
                          : 'bg-[#FFF5DC]/95 hover:bg-[#FFFBEB] border-[#5C3317] text-[#451A03]'
                      }`}
                    >
                      <img
                        src={rp.avatarUrl}
                        alt={rp.displayName}
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded-full object-cover border border-[#854D27]"
                      />
                      <span className="truncate max-w-[90px]">{rp.displayName.split(' ')[0]}</span>
                      <span className="text-[9px] uppercase font-mono px-1 rounded bg-[#E5C997] text-[#78350F]">
                        {isHost ? 'Dono' : 'Visita'}{inHouse ? ' · Casa' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {isVisiting && visitingFarm && (
              <div className="px-2.5 py-1 rounded-xl bg-[#FFF5DC]/95 border-2 border-[#5C3317] text-[#451A03] text-[11px] font-semibold flex items-center gap-1.5 shadow">
                {isAlliedWithVisited ? (
                  <>
                    <Handshake className="w-3.5 h-3.5 text-[#0066FF] shrink-0" />
                    <span>Aliado (+15% bônus) — toque no canteiro para regar</span>
                  </>
                ) : (
                  <>
                    <Swords className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                    <span>Toque em um canteiro maduro para tentar furtar</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Stardew-style Parchment Dialogue / Alert Banner */}
          {(bannerAlert || dialogueMsg) && (
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-[#FFF5DC]/95 border-2 border-[#5C3317] text-xs font-bold text-[#451A03] shadow-lg max-w-[92%] text-center pointer-events-none">
              {bannerAlert || dialogueMsg}
            </div>
          )}

          {/* Direct Player Interaction Card */}
          {selectedRemotePlayer && (
            <div
              className={`absolute z-30 w-72 max-w-[calc(100%-20px)] rounded-2xl bg-[#F8E2B4] border-3 border-[#5C3317] text-[#451A03] shadow-2xl p-3 space-y-2.5 ${
                isPortrait ? 'top-24 right-2.5' : 'bottom-20 right-24'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={selectedRemotePlayer.avatarUrl}
                    alt={selectedRemotePlayer.displayName}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-xl object-cover border-2 border-[#854D27] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-display font-bold truncate">
                      {selectedRemotePlayer.displayName}
                    </div>
                    <div className="text-[10px] font-mono text-[#78350F] truncate">
                      @{selectedRemotePlayer.username} ·{' '}
                      {selectedRemotePlayer.uid === activeFarm.uid ? 'Dono da Fazenda' : 'Visitante'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRemoteUid(null)}
                  className="w-7 h-7 rounded-lg bg-[#E5C997] hover:bg-[#D4A15E] flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Fechar interação"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerEmote(
                      'wave',
                      '👋',
                      `${currentUser.displayName} acenou para ${selectedRemotePlayer.displayName}!`
                    );
                    showToast(`Você acenou para ${selectedRemotePlayer.displayName}!`);
                  }}
                  className="px-2.5 py-2 rounded-xl bg-[#FFF7E2] hover:bg-[#FFFBEB] border-2 border-[#C89B62] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span>👋</span>
                  <span>Acenar</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await sendComplimentToPlayer(
                      selectedRemotePlayer.uid,
                      selectedRemotePlayer.displayName
                    );
                    showToast(res.message);
                    if (res.ok) {
                      triggerEmote('star', '⭐');
                      void sendFarmChatMessage(
                        `${currentUser.displayName} elogiou ${selectedRemotePlayer.displayName}! ⭐`,
                        'action'
                      );
                    }
                  }}
                  className="px-2.5 py-2 rounded-xl bg-[#FEF9C3] hover:bg-[#FEF08A] border-2 border-[#CA8A04] text-[#713F12] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5 text-[#CA8A04]" />
                  <span>Elogiar</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await sendGiftToPlayer(
                      selectedRemotePlayer.uid,
                      selectedRemotePlayer.displayName,
                      15
                    );
                    showToast(res.message);
                    if (res.ok) {
                      addPopup(farmerRef.current.x, farmerRef.current.y - 20, '-15 ++COINS', '#FACC15');
                      triggerEmote('heart', '🎁');
                      void sendFarmChatMessage(
                        `${currentUser.displayName} presenteou ${selectedRemotePlayer.displayName} com +15 ++COINS! 🎁`,
                        'action'
                      );
                    }
                  }}
                  className="col-span-2 px-2.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border-2 border-[#14532D] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>Presentear 15 ++COINS</span>
                </button>

                {isVisiting && visitingFarm && selectedRemotePlayer.uid === visitingFarm.uid && isAlliedWithVisited ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await helpWaterFriendFarm(visitingFarm);
                      showToast(res.message);
                      if (res.ok) {
                        void sendFarmChatMessage(
                          `${currentUser.displayName} ajudou a regar a fazenda de ${selectedRemotePlayer.displayName}! 💧`,
                          'action'
                        );
                      }
                    }}
                    className="px-2.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] border-2 border-[#075985] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Droplets className="w-3.5 h-3.5" />
                    <span>Regar</span>
                  </button>
                ) : selectedRemoteAlliance?.status === 'active' ? (
                  <div className="px-2.5 py-2 rounded-xl bg-[#DCFCE7] border-2 border-[#16A34A] text-[#15803D] text-[11px] font-bold flex items-center justify-center gap-1">
                    <Handshake className="w-3.5 h-3.5" />
                    <span>Aliados</span>
                  </div>
                ) : selectedRemoteAlliance?.status === 'pending' ? (
                  <div className="px-2.5 py-2 rounded-xl bg-[#E5C997] border-2 border-[#C89B62] text-[#78350F] text-[11px] font-bold flex items-center justify-center">
                    Aliança Pendente
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await sendAllianceRequest(selectedRemotePlayer.uid);
                      showToast(`Convite de Aliança enviado para ${selectedRemotePlayer.displayName}!`);
                      void sendFarmChatMessage(
                        `${currentUser.displayName} propôs uma Aliança para ${selectedRemotePlayer.displayName}! 🤝`,
                        'action'
                      );
                    }}
                    className="px-2.5 py-2 rounded-xl bg-[#E5B87B] hover:bg-[#D4A15E] border-2 border-[#854D27] text-[#451A03] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Handshake className="w-3.5 h-3.5" />
                    <span>Aliança</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setChatOpen(true);
                    setSelectedRemoteUid(null);
                  }}
                  className="px-2.5 py-2 rounded-xl bg-[#FFF7E2] hover:bg-[#FFFBEB] border-2 border-[#5C3317] text-[#451A03] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Chat</span>
                </button>
              </div>
            </div>
          )}

          {/* Collapsible Live Farm Chat Drawer */}
          {chatOpen && (
            <div
              className={`absolute z-30 flex flex-col rounded-2xl bg-[#F8E2B4]/95 border-3 border-[#5C3317] text-[#451A03] shadow-2xl overflow-hidden ${
                isPortrait
                  ? 'inset-x-2.5 bottom-2.5 max-h-[62%]'
                  : 'bottom-16 left-3 w-80 max-w-[calc(100%-24px)] h-72'
              }`}
            >
              <div className="px-3 py-2 bg-gradient-to-b from-[#854D27] to-[#6B3A18] border-b-2 border-[#3A1B08] text-[#FFF5DC] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 text-xs font-display font-bold truncate">
                  <MessageSquare className="w-3.5 h-3.5 text-[#FDE047] shrink-0" />
                  <span className="truncate">Chat · {activeFarm.farmName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  className="w-7 h-7 rounded-lg bg-[#3A1B08]/50 hover:bg-[#3A1B08] flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Fechar chat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
                {chatMessages.length === 0 ? (
                  <div className="text-[11px] text-[#78350F] text-center py-4">
                    Nenhuma mensagem ainda. Diga oi para quem visitar a fazenda!
                  </div>
                ) : (
                  chatMessages.map((msg) => {
                    const isMine = msg.senderUid === currentUser.uid;
                    if (msg.kind === 'emote' || msg.kind === 'action') {
                      return (
                        <div
                          key={msg.id}
                          className="px-2.5 py-1 rounded-xl bg-[#FFF7E2]/90 border border-[#C89B62] text-[11px] text-[#78350F] font-semibold"
                        >
                          {msg.text}
                        </div>
                      );
                    }
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-start gap-1.5 ${isMine ? 'flex-row-reverse text-right' : ''}`}
                      >
                        <img
                          src={msg.senderAvatarUrl}
                          alt={msg.senderName}
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-lg object-cover border border-[#854D27] shrink-0 mt-0.5"
                        />
                        <div
                          className={`px-2.5 py-1.5 rounded-xl border text-xs max-w-[82%] break-words ${
                            isMine
                              ? 'bg-[#DCFCE7] border-[#16A34A]/50 text-[#14532D]'
                              : 'bg-[#FFFDF5] border-[#C89B62] text-[#451A03]'
                          }`}
                        >
                          <div className="text-[10px] font-bold text-[#854D27] leading-tight">
                            {msg.senderName}
                          </div>
                          <div className="leading-snug">{msg.text}</div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* 1-tap quick phrases */}
              <div className="px-2 py-1 border-t border-[#C89B62] bg-[#F3D59B]/70 flex items-center gap-1 overflow-x-auto shrink-0">
                {[
                  { label: '👋 Oi!', text: 'Oi! Tudo bem?' },
                  { label: '❤️ Linda fazenda!', text: 'Que fazenda linda!' },
                  { label: '💧 Vou regar!', text: 'Vou ajudar a regar!' },
                  { label: '🤝 Aliança?', text: 'Bora fazer uma aliança?' },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => void sendFarmChatMessage(q.text, 'chat')}
                    className="px-2 py-0.5 rounded-lg bg-[#FFF7E2] hover:bg-[#FFFBEB] border border-[#854D27]/50 text-[10px] font-bold text-[#451A03] whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleSendChatSubmit}
                className="p-2 bg-[#E5C997] border-t-2 border-[#C89B62] flex items-center gap-1.5 shrink-0"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={200}
                  placeholder="Escreva na fazenda..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-[#FFFDF5] border-2 border-[#854D27] text-xs text-[#451A03] placeholder:text-[#9A6B42] focus:outline-none focus:border-[#0066FF]"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="px-3 py-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-40 border-2 border-[#14532D] text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  aria-label="Enviar mensagem"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}

          {/* Landscape / Desktop Right-Side Compact Farm Menu Strip */}
          {!isPortrait && (
            <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
              {navButtons.map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => {
                    playFarmSfx('open');
                    setActivePanel(btn.key);
                  }}
                  className="relative px-2.5 py-2 rounded-xl bg-[#F8E2B4]/95 hover:bg-[#FFFBEB] border-2 border-[#5C3317] text-[#451A03] text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer min-h-[36px]"
                >
                  <span className="text-[#854D27]">{btn.icon}</span>
                  <span>{btn.label}</span>
                  {btn.badge && btn.badge > 0 ? (
                    <span className="ml-auto px-1.5 py-0.2 rounded-full bg-[#DC2626] text-white text-[10px] font-mono">
                      {btn.badge}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          )}

          {/* Landscape Touch D-Pad (only on touchscreens / compact landscape) */}
          {!isPortrait && (
            <div className="lg:hidden absolute bottom-16 left-3 z-20 flex items-end gap-2">
              <div className="grid grid-cols-3 gap-1 bg-[#5C3317]/85 p-1.5 rounded-2xl border-2 border-[#D99B52]">
                <div />
                <button
                  type="button"
                  onPointerDown={() => setDpad(0, -1)}
                  onPointerUp={() => setDpad(0, 0)}
                  onPointerLeave={() => setDpad(0, 0)}
                  className="w-9 h-9 rounded-lg bg-[#F8E2B4]/90 active:bg-[#FACC15] text-[#451A03] flex items-center justify-center"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <div />
                <button
                  type="button"
                  onPointerDown={() => setDpad(-1, 0)}
                  onPointerUp={() => setDpad(0, 0)}
                  onPointerLeave={() => setDpad(0, 0)}
                  className="w-9 h-9 rounded-lg bg-[#F8E2B4]/90 active:bg-[#FACC15] text-[#451A03] flex items-center justify-center"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onPointerDown={() => setDpad(0, 1)}
                  onPointerUp={() => setDpad(0, 0)}
                  onPointerLeave={() => setDpad(0, 0)}
                  className="w-9 h-9 rounded-lg bg-[#F8E2B4]/90 active:bg-[#FACC15] text-[#451A03] flex items-center justify-center"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onPointerDown={() => setDpad(1, 0)}
                  onPointerUp={() => setDpad(0, 0)}
                  onPointerLeave={() => setDpad(0, 0)}
                  className="w-9 h-9 rounded-lg bg-[#F8E2B4]/90 active:bg-[#FACC15] text-[#451A03] flex items-center justify-center"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Authentic Stardew Valley Wooden Bottom Hotbar OR House Decorator Tray (Landscape & Desktop) */}
          {!isPortrait && scene === 'house' && decorateMode && !isVisiting ? (
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[96%]">
              {(placingItemId || selectedPlacedItem) && (
                <div className="px-3 py-1.5 rounded-xl bg-[#FFF5DC] border-2 border-[#5C3317] text-[#451A03] text-xs font-bold flex items-center gap-2 shadow-lg">
                  {placingItemId ? (
                    <>
                      <span>Toque no cômodo para posicionar: {FURNITURE_CATALOG[placingItemId].name}</span>
                      <button
                        type="button"
                        onClick={() => setPlacingItemId(null)}
                        className="px-2 py-0.5 rounded-lg bg-[#E5C997] hover:bg-[#D4A15E] text-[11px] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : selectedPlacedItem ? (
                    <>
                      <span>{FURNITURE_CATALOG[selectedPlacedItem.itemId].name} · Toque no cômodo para mover</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await removePlacedFurniture(selectedPlacedItem.id);
                          showToast(res.message);
                          setSelectedPlacedId(null);
                        }}
                        className="px-2 py-0.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Guardar</span>
                      </button>
                    </>
                  ) : null}
                </div>
              )}

              <div className="flex items-center gap-1.5 bg-[#7C441E]/95 border-2 border-[#3A1B08] p-1.5 rounded-2xl shadow-2xl max-w-full overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    playFarmSfx('open');
                    setActivePanel('furniture');
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[#0066FF] hover:bg-[#0047CC] border-2 border-[#1E3A8A] text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sofa className="w-3.5 h-3.5" />
                  <span>+ Loja</span>
                </button>

                {myInterior.ownedWallpapers.map((wid) => (
                  <button
                    key={wid}
                    type="button"
                    onClick={async () => showToast((await buyOrEquipWallpaper(wid)).message)}
                    className={`px-2 py-1.5 rounded-xl border-2 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      myInterior.wallpaper === wid
                        ? 'bg-[#FFF5DC] border-[#38BDF8] text-[#0B1730]'
                        : 'bg-[#F8E2B4]/85 border-[#5C3317] text-[#451A03]'
                    }`}
                  >
                    🎨 {WALLPAPER_CATALOG[wid].name.split(' ')[0]}
                  </button>
                ))}

                {myInterior.ownedFloors.map((fid) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={async () => showToast((await buyOrEquipFloor(fid)).message)}
                    className={`px-2 py-1.5 rounded-xl border-2 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      myInterior.floor === fid
                        ? 'bg-[#FFF5DC] border-[#FACC15] text-[#451A03]'
                        : 'bg-[#F8E2B4]/85 border-[#5C3317] text-[#451A03]'
                    }`}
                  >
                    🪵 {FLOOR_CATALOG[fid].name.split(' ')[0]}
                  </button>
                ))}

                <div className="w-0.5 h-6 bg-[#3A1B08]/50 mx-0.5 shrink-0" />

                {availableFurnitureToPlace.length === 0 ? (
                  <span className="text-[11px] text-[#FDE68A] px-2 whitespace-nowrap">
                    Toque em um móvel no quarto para mover ou compre mais na Loja!
                  </span>
                ) : (
                  availableFurnitureToPlace.map(({ def, available }) => {
                    const active = placingItemId === def.id;
                    return (
                      <button
                        key={def.id}
                        type="button"
                        onClick={() => {
                          playFarmSfx('click');
                          setSelectedPlacedId(null);
                          setPlacingItemId(active ? null : def.id);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl border-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#FEF08A] border-[#16A34A] text-[#14532D]'
                            : 'bg-[#FFF7E2] border-[#5C3317] text-[#451A03]'
                        }`}
                      >
                        {def.name.split(' ')[0]} (x{available})
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : !isPortrait ? (
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-[#7C441E]/95 border-2 border-[#3A1B08] p-1.5 rounded-2xl shadow-2xl max-w-[96%] overflow-x-auto">
              {scene === 'house' ? (
                <>
                  <button
                    type="button"
                    onClick={exitHouse}
                    className="px-3 py-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#DC2626] border-2 border-[#7F1D1D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <DoorOpen className="w-4 h-4" />
                    <span>Sair para o Pátio</span>
                  </button>
                  {!isVisiting && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          playFarmSfx('open');
                          setActivePanel('furniture');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#0066FF] hover:bg-[#0047CC] border-2 border-[#1E3A8A] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Sofa className="w-4 h-4" />
                        <span>Loja de Móveis</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playFarmSfx('click');
                          setDecorateMode(true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] border-2 border-[#78350F] text-[#451A03] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Paintbrush className="w-4 h-4" />
                        <span>Decorar Casa</span>
                      </button>
                    </>
                  )}
                </>
              ) : (
                <>
                  {toolsList.map((t) => {
                    const active = activeTool === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          playFarmSfx('click');
                          setActiveTool(t.id);
                        }}
                        title={`${t.label} (${t.keyHint})`}
                        className={`relative px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 border-2 transition-transform ${
                          active
                            ? 'bg-[#FFF5DC] border-[#FACC15] text-[#451A03] -translate-y-0.5 shadow'
                            : 'bg-[#F8E2B4]/85 border-[#5C3317] text-[#5C3317] hover:bg-[#FFF5DC]'
                        }`}
                      >
                        <span className="text-[10px] font-mono opacity-65">{t.keyHint}</span>
                        {t.icon}
                        <span className="hidden sm:inline">{t.label}</span>
                      </button>
                    );
                  })}

                  <div className="w-0.5 h-7 bg-[#3A1B08]/50 mx-0.5 shrink-0" />

                  {ownedSeeds.slice(0, 6).map((cid, idx) => {
                    const def = CROP_CATALOG[cid];
                    const count = myFarm.inventory[`seed_${cid}`] || 0;
                    const active = activeTool === 'seed' && selectedSeed === cid;
                    const keyNum = idx === 5 ? '0' : String(idx + 5);
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => {
                          playFarmSfx('click');
                          setSelectedSeed(cid);
                          setActiveTool('seed');
                        }}
                        title={`${def.name} (${keyNum})`}
                        className={`relative px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 border-2 transition-transform ${
                          active
                            ? 'bg-[#FFF5DC] border-[#16A34A] text-[#14532D] -translate-y-0.5 shadow'
                            : 'bg-[#F8E2B4]/85 border-[#5C3317] text-[#451A03] hover:bg-[#FFF5DC]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-[#451A03]/40 shrink-0"
                          style={{ backgroundColor: def.colorPrimary }}
                        />
                        <span className="hidden md:inline">{def.name.split(' ')[0]}</span>
                        <span className="font-mono text-[11px] text-[#9A3412]">x{count}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={triggerFarmerAction}
                    className="px-3 py-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border-2 border-[#14532D] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {primaryActionLabel} (Espaço)
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>

        {/* Portrait Mobile Warm Wooden Dock (Zero-Clipping Orientation Adaptation) */}
        {isPortrait && (
          <div className="shrink-0 bg-gradient-to-b from-[#6B3A18] to-[#4A250D] border-t-2 border-[#D99B52] p-2.5 space-y-2 pb-safe">
            <div className="flex items-center justify-between gap-2">
              {/* Touch D-Pad */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onPointerDown={() => setDpad(-1, 0)}
                  onPointerUp={() => setDpad(0, 0)}
                  onPointerLeave={() => setDpad(0, 0)}
                  className="w-11 h-11 rounded-xl bg-[#F8E2B4] active:bg-[#FACC15] text-[#451A03] border-2 border-[#3A1B08] flex items-center justify-center"
                  aria-label="Mover esquerda"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onPointerDown={() => setDpad(0, -1)}
                    onPointerUp={() => setDpad(0, 0)}
                    onPointerLeave={() => setDpad(0, 0)}
                    className="w-11 h-9 rounded-xl bg-[#F8E2B4] active:bg-[#FACC15] text-[#451A03] border-2 border-[#3A1B08] flex items-center justify-center"
                    aria-label="Mover cima"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => setDpad(0, 1)}
                    onPointerUp={() => setDpad(0, 0)}
                    onPointerLeave={() => setDpad(0, 0)}
                    className="w-11 h-9 rounded-xl bg-[#F8E2B4] active:bg-[#FACC15] text-[#451A03] border-2 border-[#3A1B08] flex items-center justify-center"
                    aria-label="Mover baixo"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onPointerDown={() => setDpad(1, 0)}
                  onPointerUp={() => setDpad(0, 0)}
                  onPointerLeave={() => setDpad(0, 0)}
                  className="w-11 h-11 rounded-xl bg-[#F8E2B4] active:bg-[#FACC15] text-[#451A03] border-2 border-[#3A1B08] flex items-center justify-center"
                  aria-label="Mover direita"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>

              {/* Action + Hotbar Seeds OR House Decorator Controls (Portrait Mobile) */}
              <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                {scene === 'house' && decorateMode && !isVisiting ? (
                  <>
                    <div className="flex items-center gap-1.5">
                      {selectedPlacedItem ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await removePlacedFurniture(selectedPlacedItem.id);
                            showToast(res.message);
                            setSelectedPlacedId(null);
                          }}
                          className="flex-1 py-2 px-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold flex items-center justify-center gap-1 min-h-[40px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Guardar {FURNITURE_CATALOG[selectedPlacedItem.itemId].name.split(' ')[0]}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDecorateMode(false)}
                          className="flex-1 py-2 px-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold min-h-[40px]"
                        >
                          {placingItemId ? `Toque na sala: ${FURNITURE_CATALOG[placingItemId].name.split(' ')[0]}` : 'Concluir Decoração'}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {myInterior.ownedWallpapers.map((wid) => (
                        <button
                          key={wid}
                          type="button"
                          onClick={async () => showToast((await buyOrEquipWallpaper(wid)).message)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border ${
                            myInterior.wallpaper === wid
                              ? 'bg-[#FFF5DC] border-[#38BDF8] text-[#0B1730]'
                              : 'bg-[#3A1B08]/70 border-[#D99B52]/40 text-[#F8E2B4]'
                          }`}
                        >
                          🎨 {WALLPAPER_CATALOG[wid].name.split(' ')[0]}
                        </button>
                      ))}
                      {myInterior.ownedFloors.map((fid) => (
                        <button
                          key={fid}
                          type="button"
                          onClick={async () => showToast((await buyOrEquipFloor(fid)).message)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border ${
                            myInterior.floor === fid
                              ? 'bg-[#FFF5DC] border-[#FACC15] text-[#451A03]'
                              : 'bg-[#3A1B08]/70 border-[#D99B52]/40 text-[#F8E2B4]'
                          }`}
                        >
                          🪵 {FLOOR_CATALOG[fid].name.split(' ')[0]}
                        </button>
                      ))}
                      {availableFurnitureToPlace.map(({ def, available }) => (
                        <button
                          key={def.id}
                          type="button"
                          onClick={() => {
                            setSelectedPlacedId(null);
                            setPlacingItemId(placingItemId === def.id ? null : def.id);
                          }}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border ${
                            placingItemId === def.id
                              ? 'bg-[#FEF08A] border-[#16A34A] text-[#14532D]'
                              : 'bg-[#3A1B08]/70 border-[#D99B52]/40 text-[#F8E2B4]'
                          }`}
                        >
                          {def.name.split(' ')[0]} x{available}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={scene === 'house' ? exitHouse : triggerFarmerAction}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#16A34A] active:bg-[#15803D] border-2 border-[#14532D] text-white text-xs font-bold cursor-pointer min-h-[44px] truncate shadow"
                    >
                      {scene === 'house' ? 'Sair para o Pátio' : primaryActionLabel}
                    </button>
                    {scene === 'house' && !isVisiting ? (
                      <div className="flex items-center gap-1 overflow-x-auto">
                        <button
                          type="button"
                          onClick={() => setActivePanel('furniture')}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0066FF] text-white text-[11px] font-bold whitespace-nowrap"
                        >
                          🛋️ Loja Móveis
                        </button>
                        <button
                          type="button"
                          onClick={() => setDecorateMode(true)}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#FACC15] text-[#451A03] text-[11px] font-bold whitespace-nowrap"
                        >
                          🎨 Decorar
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 overflow-x-auto">
                        {toolsList.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveTool(t.id)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border flex items-center gap-1 ${
                              activeTool === t.id
                                ? 'bg-[#FFF5DC] border-[#FACC15] text-[#451A03]'
                                : 'bg-[#3A1B08]/70 border-[#D99B52]/40 text-[#F8E2B4]'
                            }`}
                          >
                            {t.icon}
                          </button>
                        ))}
                        {ownedSeeds.slice(0, 4).map((cid) => (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => {
                              setSelectedSeed(cid);
                              setActiveTool('seed');
                            }}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border ${
                              activeTool === 'seed' && selectedSeed === cid
                                ? 'bg-[#FFF5DC] border-[#16A34A] text-[#14532D]'
                                : 'bg-[#3A1B08]/70 border-[#D99B52]/40 text-[#F8E2B4]'
                            }`}
                          >
                            {CROP_CATALOG[cid].name.split(' ')[0]} x{myFarm.inventory[`seed_${cid}`] || 0}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Menu Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
              {navButtons.map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => {
                    playFarmSfx('open');
                    setActivePanel(btn.key);
                  }}
                  className="relative px-3 py-2 rounded-xl bg-[#F8E2B4] active:bg-[#FFFBEB] border-2 border-[#3A1B08] text-[#451A03] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <span className="text-[#854D27]">{btn.icon}</span>
                  <span>{btn.label}</span>
                  {btn.badge && btn.badge > 0 ? (
                    <span className="px-1.5 rounded-full bg-[#DC2626] text-white text-[10px] font-mono">
                      {btn.badge}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Furniture Store Modal */}
      {activePanel === 'furniture' && (
        <FurnitureShopModal
          coins={myFarm.coins}
          houseInterior={myFarm.houseInterior}
          onClose={() => setActivePanel(null)}
          onBuyOrEquipWallpaper={buyOrEquipWallpaper}
          onBuyOrEquipFloor={buyOrEquipFloor}
          onBuyFurniture={buyFurniture}
          onEnterHouseDecorate={() => {
            setActivePanel(null);
            setVisitingUid(null);
            enterHouse();
            setDecorateMode(true);
          }}
          onToast={showToast}
        />
      )}

      {/* Stardew Wooden & Parchment Modals */}
      {activePanel && activePanel !== 'furniture' && (
        <div
          onClick={() => setActivePanel(null)}
          className="fixed inset-0 z-50 bg-[#1B0E06]/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xl max-h-[86dvh] rounded-t-3xl sm:rounded-3xl bg-[#F6DFB0] border-4 border-[#5C3317] text-[#451A03] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 bg-gradient-to-b from-[#854D27] to-[#6B3A18] border-b-2 border-[#3A1B08] text-[#FFF5DC] flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-base">
                <span className="text-[#FDE047]">
                  {navButtons.find((b) => b.key === activePanel)?.icon}
                </span>
                <span>
                  {activePanel === 'shop' && 'Armazém & Sementes'}
                  {activePanel === 'inventory' && 'Bolsa & Caixa de Vendas'}
                  {activePanel === 'animals' && 'Cercado de Animais'}
                  {activePanel === 'buildings' && 'Carpintaria & Construções'}
                  {activePanel === 'missions' && 'Quadro de Missões'}
                  {activePanel === 'social' && 'Visitas, Furtos & Alianças'}
                  {activePanel === 'mailbox' && 'Caixa de Correio da Fazenda'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className="w-9 h-9 rounded-full bg-[#3A1B08]/50 hover:bg-[#3A1B08] flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
              {/* SHOP */}
              {activePanel === 'shop' && (
                <>
                  <div className="p-3.5 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold">Adubo Turbo</div>
                      <div className="text-xs text-[#78350F]">
                        Acelera o crescimento em 25% (+8 XP)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => showToast((await buyFertilizer(2)).message)}
                      className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border-2 border-[#14532D] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      2x por 30 ++COINS
                    </button>
                  </div>

                  {(Object.keys(CROP_CATALOG) as CropId[]).map((cid) => {
                    const def = CROP_CATALOG[cid];
                    const locked = levelState.level < def.unlockLevel;
                    return (
                      <div
                        key={cid}
                        className="p-3.5 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-[#451A03]/40 shrink-0"
                              style={{ backgroundColor: def.colorPrimary }}
                            />
                            <span className="text-sm font-bold truncate">{def.name}</span>
                            {locked && (
                              <span className="text-[11px] font-mono font-bold text-[#B45309]">
                                Nv. {def.unlockLevel}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#78350F] mt-0.5">
                            {def.growSeconds}s · Vende por {def.sellPrice} ++COINS · +{def.xpReward} XP
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={locked}
                            onClick={async () => showToast((await buySeed(cid, 1)).message)}
                            className="px-3 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] border-2 border-[#78350F] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                          >
                            1x ({def.seedCost})
                          </button>
                          <button
                            type="button"
                            disabled={locked}
                            onClick={async () => showToast((await buySeed(cid, 5)).message)}
                            className="px-3 py-2 rounded-xl bg-[#E5B87B] hover:bg-[#D4A15E] border-2 border-[#854D27] text-[#451A03] text-xs font-bold cursor-pointer disabled:opacity-40"
                          >
                            5x ({def.seedCost * 5})
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}

              {/* INVENTORY & SHIPPING BIN */}
              {activePanel === 'inventory' && (
                <>
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#78350F]">Produtos para Caixa de Vendas</h4>
                    {Object.values(ANIMAL_CATALOG).map((aDef) => {
                      const qty = myFarm.inventory[aDef.productKey] || 0;
                      const hasBarn = myFarm.buildings.some((b) => b.type === 'barn');
                      const unitPrice = hasBarn
                        ? Math.round(aDef.sellPrice * 1.2)
                        : aDef.sellPrice;
                      return (
                        <div
                          key={aDef.productKey}
                          className="p-3 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-bold">
                              {aDef.productName}{' '}
                              <span className="font-mono text-[#B45309]">x{qty}</span>
                            </div>
                            <div className="text-xs text-[#78350F]">
                              Vale {unitPrice} ++COINS cada
                            </div>
                          </div>
                          {qty > 0 && (
                            <button
                              type="button"
                              onClick={async () =>
                                showToast((await sellProduct(aDef.productKey, qty)).message)
                              }
                              className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border-2 border-[#14532D] text-white text-xs font-bold cursor-pointer"
                            >
                              Vender tudo (+{qty * unitPrice})
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-2 border-t-2 border-[#C89B62]">
                    <h4 className="text-xs font-bold text-[#78350F]">Sementes na Bolsa</h4>
                    {ownedSeeds.length === 0 ? (
                      <p className="text-xs text-[#78350F]">
                        Nenhuma semente na bolsa. Visite o Armazém!
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ownedSeeds.map((cid) => (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => {
                              setSelectedSeed(cid);
                              setActiveTool('seed');
                              setActivePanel(null);
                            }}
                            className="p-3 rounded-2xl bg-[#FFF7E2] hover:bg-[#FFFBEB] border-2 border-[#C89B62] flex items-center justify-between cursor-pointer text-left"
                          >
                            <div>
                              <div className="text-xs font-bold">{CROP_CATALOG[cid].name}</div>
                              <div className="text-[11px] text-[#15803D] font-semibold">
                                Toque para equipar
                              </div>
                            </div>
                            <span className="font-mono text-sm font-bold text-[#B45309]">
                              x{myFarm.inventory[`seed_${cid}`] || 0}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* ANIMALS */}
              {activePanel === 'animals' && (
                <>
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#78350F]">
                      Seus Animais ({myFarm.animals.length}/12)
                    </h4>
                    {myFarm.animals.map((a) => {
                      const def = ANIMAL_CATALOG[a.type];
                      const elapsed = nowTick - a.lastCollectedMs;
                      const ready = elapsed >= def.produceSeconds * 1000;
                      const wait = Math.max(
                        0,
                        Math.ceil((def.produceSeconds * 1000 - elapsed) / 1000)
                      );
                      return (
                        <div
                          key={a.id}
                          className="p-3 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-bold">{a.name}</div>
                            <div className="text-xs text-[#78350F]">
                              {def.productName} · {ready ? 'Pronto para coletar!' : `Em ${wait}s`}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!ready}
                            onClick={async () => showToast((await collectAnimal(a.id)).message)}
                            className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border-2 border-[#14532D] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                          >
                            Coletar
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-2 border-t-2 border-[#C89B62]">
                    <h4 className="text-xs font-bold text-[#78350F]">Adotar Novos Animais</h4>
                    {(Object.keys(ANIMAL_CATALOG) as AnimalType[]).map((t) => {
                      const def = ANIMAL_CATALOG[t];
                      const locked = levelState.level < def.unlockLevel;
                      return (
                        <div
                          key={t}
                          className="p-3 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-bold">
                              {def.name}{' '}
                              {locked && (
                                <span className="text-xs font-mono text-[#B45309]">
                                  (Nv. {def.unlockLevel})
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#78350F]">{def.description}</div>
                          </div>
                          <button
                            type="button"
                            disabled={locked}
                            onClick={async () => showToast((await buyAnimal(t)).message)}
                            className="px-3.5 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] border-2 border-[#78350F] text-white text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-40"
                          >
                            {def.cost} ++COINS
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* BUILDINGS */}
              {activePanel === 'buildings' &&
                (Object.keys(BUILDING_CATALOG) as BuildingType[]).map((bType) => {
                  const def = BUILDING_CATALOG[bType];
                  const built = myFarm.buildings.some((b) => b.type === bType);
                  const locked = levelState.level < def.unlockLevel;
                  return (
                    <div
                      key={bType}
                      className="p-3.5 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Hammer className="w-4 h-4 text-[#854D27]" />
                          <span className="text-sm font-bold">{def.name}</span>
                          {locked && (
                            <span className="text-xs font-mono text-[#B45309]">
                              Nv. {def.unlockLevel}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-[#15803D] mt-0.5">
                          {def.bonusText}
                        </div>
                        <p className="text-xs text-[#78350F] mt-0.5">{def.description}</p>
                      </div>
                      {built ? (
                        <span className="px-3 py-1.5 rounded-xl bg-[#DCFCE7] border-2 border-[#16A34A] text-[#15803D] text-xs font-bold shrink-0">
                          Construído
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={locked}
                          onClick={async () => showToast((await buyBuilding(bType)).message)}
                          className="px-3.5 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] border-2 border-[#78350F] text-white text-xs font-bold cursor-pointer shrink-0 disabled:opacity-40"
                        >
                          {def.cost} ++COINS
                        </button>
                      )}
                    </div>
                  );
                })}

              {/* MISSIONS */}
              {activePanel === 'missions' &&
                FARM_MISSIONS.map((m) => {
                  const claimed = Boolean(myFarm.missions[m.id]);
                  const current =
                    m.statKey === 'alliancesCount'
                      ? activeAllyUids.length
                      : myFarm.stats[m.statKey] || 0;
                  const done = current >= m.target;
                  const pct = Math.min(100, Math.round((current / m.target) * 100));
                  return (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold">{m.title}</div>
                          <div className="text-xs text-[#78350F]">{m.description}</div>
                        </div>
                        {claimed ? (
                          <span className="text-xs font-bold text-[#15803D]">Resgatada</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!done}
                            onClick={async () => showToast((await claimMission(m.id)).message)}
                            className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] border-2 border-[#14532D] text-white text-xs font-bold cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            +{m.rewardCoins} ++COINS
                          </button>
                        )}
                      </div>
                      <div className="h-2 rounded-full bg-[#E5C997] overflow-hidden">
                        <div
                          className="h-full bg-[#16A34A] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="text-[11px] font-mono text-[#78350F] tabular-nums">
                        Progresso: {Math.min(current, m.target)}/{m.target} · Prêmio: +{m.rewardXp} XP
                      </div>
                    </div>
                  );
                })}

              {/* MAILBOX */}
              {activePanel === 'mailbox' && (
                <div className="space-y-2.5">
                  {incomingEvents.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#78350F] bg-[#FFF7E2] rounded-2xl border-2 border-[#C89B62]">
                      Nenhuma carta nova no correio ainda. Visite fazendas do clube ou forme alianças!
                    </div>
                  ) : (
                    incomingEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3.5 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] flex items-center gap-3"
                      >
                        <img
                          src={ev.actorAvatarUrl}
                          alt={ev.actorName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover border border-[#854D27] shrink-0"
                        />
                        <div className="min-w-0 text-xs">
                          <span className="font-bold">{ev.actorName}</span>{' '}
                          {ev.type === 'water_help'
                            ? 'ajudou a regar suas plantações!'
                            : ev.type === 'theft'
                            ? `furtou ${ev.cropName || 'uma colheita'} da sua fazenda.`
                            : ev.type === 'gift'
                            ? `enviou +${ev.coinsDelta} ++COINS de presente!`
                            : ev.type === 'compliment'
                            ? 'elogiou sua fazenda (+10 XP)!'
                            : 'visitou a sua fazenda.'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* VISITS, THEFTS & ALLIANCES */}
              {activePanel === 'social' && (
                <div className="space-y-3">
                  {alliances
                    .filter((a) => a.status === 'pending' && a.recipientId === currentUser.uid)
                    .map((req) => {
                      const sender = clubFarms.find((f) => f.uid === req.requesterId);
                      return (
                        <div
                          key={req.id}
                          className="p-3 rounded-2xl bg-[#DBEAFE] border-2 border-[#2563EB] flex items-center justify-between gap-3"
                        >
                          <div className="text-xs text-[#0B1730]">
                            <strong>{sender?.displayName || 'Membro'}</strong> propôs uma Aliança (+15% bônus de colheita).
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => acceptAlliance(req.id)}
                              className="px-3 py-1.5 rounded-xl bg-[#16A34A] text-white text-xs font-bold cursor-pointer"
                            >
                              Aceitar
                            </button>
                            <button
                              type="button"
                              onClick={() => removeAlliance(req.id)}
                              className="px-3 py-1.5 rounded-xl bg-white border border-[#94A3B8] text-xs font-bold cursor-pointer"
                            >
                              Recusar
                            </button>
                          </div>
                        </div>
                      );
                    })}

                  {clubFarms.filter((f) => f.uid !== currentUser.uid).length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#78350F] bg-[#FFF7E2] rounded-2xl border-2 border-[#C89B62]">
                      Outros membros aparecerão aqui assim que entrarem no MAIS MAIS FARM!
                    </div>
                  ) : (
                    clubFarms
                      .filter((f) => f.uid !== currentUser.uid)
                      .map((farm) => {
                        const alliance = alliances.find((a) => a.users.includes(farm.uid));
                        const hasShield = farm.buildings.some((b) => b.type === 'shield');
                        return (
                          <div
                            key={farm.uid}
                            className="p-3.5 rounded-2xl bg-[#FFF7E2] border-2 border-[#C89B62] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold truncate">
                                  {farm.farmName}
                                </span>
                                {hasShield && (
                                  <Shield
                                    className="w-3.5 h-3.5 text-[#0066FF]"
                                    aria-label="Possui Torre Anti-Furto"
                                  />
                                )}
                              </div>
                              <div className="text-xs font-mono text-[#78350F]">
                                @{farm.username} · Nv. {farm.level} · {farm.coins} ++COINS
                              </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setVisitingUid(farm.uid);
                                  setActivePanel(null);
                                  showToast(`Visitando ${farm.farmName}`);
                                }}
                                className="px-3 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] border-2 border-[#78350F] text-white text-xs font-bold cursor-pointer"
                              >
                                Visitar Fazenda
                              </button>

                              {alliance?.status === 'active' ? (
                                <button
                                  type="button"
                                  onClick={() => removeAlliance(alliance.id)}
                                  className="px-3 py-2 rounded-xl bg-[#DCFCE7] border-2 border-[#16A34A] text-[#15803D] text-xs font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Handshake className="w-3.5 h-3.5" />
                                  Aliados
                                </button>
                              ) : alliance?.status === 'pending' ? (
                                <span className="px-3 py-2 rounded-xl bg-[#E5C997] text-xs font-bold text-[#78350F]">
                                  Pendente
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => sendAllianceRequest(farm.uid)}
                                  className="px-3 py-2 rounded-xl bg-[#E5B87B] hover:bg-[#D4A15E] border-2 border-[#854D27] text-[#451A03] text-xs font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Handshake className="w-3.5 h-3.5" />
                                  Propor Aliança
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
