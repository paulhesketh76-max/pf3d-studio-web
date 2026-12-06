
"use strict";
function printHint(){ toast('Use the browser Print command — this workspace layout is print-clean.'); }
/* ================= PF3DPrint =================
   The printing & slicing application — and only that. Additive
   workflows beyond basic FDM (resin MSLA, SLS, MJF, DMLS metal) are
   offered solely on machine profiles validated for that process, and
   each process carries its own material-usage, production-time and
   cost model, shown with its rates — never a single generic estimate.
   The wider manufacturing workflow (multi-process orders, routing,
   scheduling, quotes) lives in PF3DManufacture; Print does not
   duplicate it, and Manufacture does not slice. */
/* Slicing profile (Paul, 6 Dec 2026): there is no single-printer picker —
   PRT.machine stays empty unless a printer was chosen in the send popup, on
   the Printers stage ("Use this printer") or by the FDM fallback button;
   prtMachine() then uses the first installed printer, or CoreXY 220 when
   nothing is installed. */
/* Per-printer identity (v5.18): an installed printer is a UNIT, not a model
   id. S.profile.printerUnits holds one record per physical printer —
   {iid, modelId, name} — so the same model can be installed four times and
   each unit keeps its own name and its own dial-in settings. The iid is
   the unique key everywhere a unit is addressed (machine id, tune store,
   print-popup checkboxes, fleet rows); the model id is only ever the
   database row the unit is. S.profile.printers stays as the derived list
   of distinct model ids, so the dock / Firebase / sync copy points that
   carry it keep working unchanged. */
var PRT={layer:0.2, infill:20, walls:3, orient:'Flat (as designed)', layerView:55, machine:'', qty:12, supLevel:'Medium', dmlsSup:'Anchor block', metal:'ss316',
  pattern:'Grid', speed:50, support:'Standard', adhesion:'Skirt', /* Grid is the default pattern: it is the one the slicer spike proved
     (bore hollow at every height), and CuraEngine 4.6.1's Gyroid fills the bore in the thin boss annulus (409 FILL segments at layer 75)
     — Gyroid stays selectable, but the default must slice the demo model correctly. */
  /* Paint-on local infill (Print brief §4: local infill / targeted reinforcement,
     worked like the §3 paint-on support blockers/enforcers). A zone is a named
     infill % AND wall count (wall thickness = walls x line width — the brief's
     §4 local wall count, painted the same way; no mainstream slicer paints wall
     thickness per region) plus brush dabs in model space. A dab is either a vertical column
     {x,y,r,z0,z1} painted in plan view, or a sphere {sph,x,y,z,r} painted in the
     section view — so interior volumes can be painted, not just the surface.
     Zones start empty: paint them on the loaded model. */
  zones:[],
  zonesVer:1,
  paint:{zone:0, tool:'paint', brush:10, reach:'through', view:'xray', z:12, newPct:60, newWalls:4},
  /* Mesh validity gate (gap 7): explicit user override for slicing an
     engine-invalid mesh; the cached verdict below. The override clears
     whenever a new model revision loads (see prtValidity). */
  validityOverride:false, _validityKey:'', _validity:null};
var PRT_MACHINES=[
 {id:'corexy220', name:'CoreXY 220 — in-house', process:'FDM', vol:[220,220,250], rate:1.10, power:0.28, mats:'fdm', validated:'Validated 12 Nov 2026', note:'0.4 mm nozzle · PEI bed · polymers to 250 °C'},
 {id:'enclosed300', name:'Enclosed FDM 300 — in-house', process:'FDM', vol:[300,300,300], rate:1.60, power:0.45, mats:'fdmht', validated:'Validated 20 Nov 2026', note:'Heated chamber 65 °C · validated for PC, PA6, PET-CF and the full polymer library'},
 {id:'msla218', name:'MSLA Resin 218 × 123 — in-house', process:'MSLA', vol:[218,123,200], rate:2.40, power:0.12, mats:'resin', validated:'Validated 26 Nov 2026', note:'8K mono LCD · paired wash & cure station · supports + wash/cure in the time model'},
 {id:'sls300', name:'SLS PA12 — bureau profile', process:'SLS', vol:[300,300,300], rate:9.50, power:2.60, mats:'powder', validated:'Bureau profile validated 18 Nov 2026', note:'No supports · powder priced with 30% refresh · 8 h cool-down counted in elapsed time'},
 {id:'mjf380', name:'MJF PA12 — bureau profile', process:'MJF', vol:[380,284,380], rate:11.00, power:3.10, mats:'powder', validated:'Bureau profile validated 18 Nov 2026', note:'No supports · fastest powder turnaround · 5 h cool-down counted in elapsed time'},
 {id:'dmls250', name:'DMLS Metal — bureau profile', process:'DMLS', vol:[250,250,325], rate:38.00, power:4.50, mats:'metal', validated:'Bureau profile validated 25 Nov 2026', note:'Anchor supports, stress relief and EDM part-off counted in post time'}
];
/* ================= v4.1 — printer profile database (brief §D) =================
   PRT_PRINTER_DB is the single list of real printers every app reads: Print
   installs from it, Split sizes pieces against it, Manufacture prices each
   machine from it. FDM + resin cover 2021–2026; Specialist covers
   commercial/industrial machines (SLS, MJF, DMLS metal) — those are older,
   long-lived industrial systems, so their years run 2014–2023. n/v figures
   from the research are null here and display as "Not published" — never
   guessed. The six legacy profiles in PRT_MACHINES stay exactly as they were
   (M1–M3); the database extends them, it does not replace them.
   Specialist bureau profiles (SLS/MJF/DMLS with no machine to send to) are
   NOT database rows — they live in PRT_BUREAU, derived from PRT_MACHINES,
   and appear in the jump menus only (see the jump-menu section below). */
var PRT_PRINTER_DB=[
  {id:'ankermake-m5',brand:'AnkerMake',model:'M5',year:2022,tech:'FDM',vol:[235,235,250],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:260,bedMax:100,speedMax:500,src:'ankermake'},
  {id:'ankermake-m5c',brand:'AnkerMake',model:'M5C',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:[0.2],nozzleMax:300,bedMax:100,speedMax:500,src:'ankermake'},
 {id:'anycubic-kobra-2',brand:'Anycubic',model:'Kobra 2',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:110,speedMax:300,src:'anycubic'},
 {id:'anycubic-kobra-2-max',brand:'Anycubic',model:'Kobra 2 Max',year:2023,tech:'FDM',vol:[420,420,500],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:90,speedMax:500,src:'anycubic'},
 {id:'anycubic-kobra-2-neo',brand:'Anycubic',model:'Kobra 2 Neo',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:110,speedMax:250,src:'anycubic'},
 {id:'anycubic-kobra-2-plus',brand:'Anycubic',model:'Kobra 2 Plus',year:2023,tech:'FDM',vol:[320,320,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:90,speedMax:500,src:'anycubic'},
 {id:'anycubic-kobra-2-pro',brand:'Anycubic',model:'Kobra 2 Pro',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:110,speedMax:500,src:'anycubic'},
 {id:'anycubic-kobra-3-max',brand:'Anycubic',model:'Kobra 3 Max',year:2024,tech:'FDM',vol:[420,420,500],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:90,speedMax:600,src:'anycubic',flags:['spec?']},
 {id:'anycubic-kobra-3-max-v2',brand:'Anycubic',model:'Kobra 3 Max V2',year:2026,tech:'FDM',vol:[420,420,500],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:350,bedMax:90,speedMax:600,src:'anycubic',flags:['spec?','year?']},
 {id:'anycubic-kobra-3-v2',brand:'Anycubic',model:'Kobra 3 V2',year:2025,tech:'FDM',vol:[255,255,260],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:110,speedMax:600,src:'anycubic'},
 {id:'anycubic-kobra-4',brand:'Anycubic',model:'Kobra 4',year:2026,tech:'FDM',vol:[260,260,260],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:600,src:'anycubic',flags:['year?']},
 {id:'anycubic-kobra-s1',brand:'Anycubic',model:'Kobra S1',year:2025,tech:'FDM',vol:[250,250,250],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:320,bedMax:120,speedMax:600,src:'anycubic'},
 {id:'anycubic-kobra-s1-combo',brand:'Anycubic',model:'Kobra S1 Combo',year:2025,tech:'FDM',vol:[250,250,250],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:320,bedMax:120,speedMax:600,src:'anycubic'},
 {id:'anycubic-kobra-s1-max',brand:'Anycubic',model:'Kobra S1 Max',year:2025,tech:'FDM',vol:[350,350,350],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:600,src:'anycubic',flags:['year?']},
 {id:'anycubic-kobra-x',brand:'Anycubic',model:'Kobra X',year:2025,tech:'FDM',vol:[260,260,260],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:600,src:'anycubic',flags:['year?']},
  {id:'anycubic-photon-d2',brand:'Anycubic',model:'Photon D2',year:2022,tech:'Resin',sub:'DLP',vol:[131,73,165],lcd:null,lcdRes:[2560,1440],layerMin:0.01,layerMax:null,speedMax:50,flags:['spec?'],src:'anycubic'},
  {id:'anycubic-photon-m3',brand:'Anycubic',model:'Photon M3',year:2022,tech:'Resin',sub:'MSLA',vol:[163,102,180],lcd:"7.6\" 4K+",lcdRes:[4098,2560],layerMin:0.01,layerMax:null,speedMax:50,src:'anycubic'},
  {id:'anycubic-photon-m3-max',brand:'Anycubic',model:'Photon M3 Max',year:2022,tech:'Resin',sub:'MSLA',vol:[298,164,300],lcd:"13.6\" 7K",lcdRes:[6480,3600],layerMin:0.01,layerMax:null,speedMax:60,src:'anycubic'},
  {id:'anycubic-photon-m3-plus',brand:'Anycubic',model:'Photon M3 Plus',year:2022,tech:'Resin',sub:'MSLA',vol:[197,122,245],lcd:"9.25\" 6K",lcdRes:[5760,3600],layerMin:0.01,layerMax:null,speedMax:100,src:'anycubic'},
  {id:'anycubic-photon-m3-premium',brand:'Anycubic',model:'Photon M3 Premium',year:2023,tech:'Resin',sub:'MSLA',vol:[219,123,250],lcd:"10\" 8K",lcdRes:[7680,4320],layerMin:0.01,layerMax:null,speedMax:null,src:'anycubic'},
  {id:'anycubic-photon-mono-2',brand:'Anycubic',model:'Photon Mono 2',year:2023,tech:'Resin',sub:'MSLA',vol:[143,89,165],lcd:"6.6\" 4K+",lcdRes:[4096,2560],layerMin:0.01,layerMax:null,speedMax:50,src:'anycubic'},
  {id:'anycubic-photon-mono-4',brand:'Anycubic',model:'Photon Mono 4',year:2024,tech:'Resin',sub:'MSLA',vol:[153.4,87,165],lcd:"7\" 10K",lcdRes:[9024,5120],layerMin:0.02,layerMax:0.15,speedMax:70,flags:['year?'],src:'anycubic'},
  {id:'anycubic-photon-mono-4-ultra',brand:'Anycubic',model:'Photon Mono 4 Ultra',year:2024,tech:'Resin',sub:'MSLA',vol:[153.4,87,165],lcd:"7\" 10K",lcdRes:[9024,5120],layerMin:0.02,layerMax:0.15,speedMax:120,src:'anycubic'},
  {id:'anycubic-photon-mono-4k',brand:'Anycubic',model:'Photon Mono 4K',year:2021,tech:'Resin',sub:'MSLA',vol:[132,80,165],lcd:"6.23\" 4K",lcdRes:[3840,2400],layerMin:0.01,layerMax:null,speedMax:50,src:'anycubic'},
  {id:'anycubic-photon-mono-m5',brand:'Anycubic',model:'Photon Mono M5',year:2023,tech:'Resin',sub:'MSLA',vol:[218.88,122.88,200],lcd:"10.1\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.15,speedMax:105,src:'anycubic'},
  {id:'anycubic-photon-mono-m5s',brand:'Anycubic',model:'Photon Mono M5s',year:2023,tech:'Resin',sub:'MSLA',vol:[218,123,200],lcd:"10.1\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.15,speedMax:105,src:'anycubic'},
  {id:'anycubic-photon-mono-m5s-pro',brand:'Anycubic',model:'Photon Mono M5s Pro',year:2024,tech:'Resin',sub:'MSLA',vol:[223.78,126.38,200],lcd:"10.1\" 14K",lcdRes:[13312,5120],layerMin:0.01,layerMax:0.15,speedMax:150,src:'anycubic'},
  {id:'anycubic-photon-mono-m7',brand:'Anycubic',model:'Photon Mono M7',year:2024,tech:'Resin',sub:'MSLA',vol:[223,126,230],lcd:"10.1\" 14K",lcdRes:[13312,5120],layerMin:0.01,layerMax:0.15,speedMax:150,src:'anycubic'},
  {id:'anycubic-photon-mono-m7-max',brand:'Anycubic',model:'Photon Mono M7 Max',year:2024,tech:'Resin',sub:'MSLA',vol:[298,164,300],lcd:"13.6\" 7K",lcdRes:[6480,3600],layerMin:0.01,layerMax:0.15,speedMax:86,src:'anycubic'},
  {id:'anycubic-photon-mono-m7-pro',brand:'Anycubic',model:'Photon Mono M7 Pro',year:2024,tech:'Resin',sub:'MSLA',vol:[223,126,230],lcd:"10.1\" 14K",lcdRes:[13312,5120],layerMin:0.01,layerMax:0.15,speedMax:170,src:'anycubic'},
  {id:'anycubic-photon-mono-x-6k',brand:'Anycubic',model:'Photon Mono X 6K',year:2021,tech:'Resin',sub:'MSLA',vol:[197,122,245],lcd:"9.25\" 6K",lcdRes:[5760,3600],layerMin:0.01,layerMax:null,speedMax:80,src:'anycubic'},
  {id:'anycubic-photon-mono-x-6ks',brand:'Anycubic',model:'Photon Mono X 6Ks',year:2023,tech:'Resin',sub:'MSLA',vol:[196,122,200],lcd:"9.1\" 6K",lcdRes:[5760,3600],layerMin:0.01,layerMax:null,speedMax:50,src:'anycubic'},
  {id:'anycubic-photon-mono-x2',brand:'Anycubic',model:'Photon Mono X2',year:2022,tech:'Resin',sub:'MSLA',vol:[196,122,200],lcd:"9.1\" 4K+",lcdRes:[4096,2560],layerMin:0.01,layerMax:null,speedMax:null,src:'anycubic'},
  {id:'anycubic-photon-p1',brand:'Anycubic',model:'Photon P1',year:2026,tech:'Resin',sub:'MSLA',vol:[223,126,230],lcd:"10.1\" 14K",lcdRes:[13312,5120],layerMin:0.02,layerMax:0.15,speedMax:35,flags:['year?','spec?'],src:'anycubic'},
  {id:'anycubic-photon-p1-max',brand:'Anycubic',model:'Photon P1 Max',year:2026,tech:'Resin',sub:'MSLA',vol:[285.5,214,300],lcd:"14\" 12K",lcdRes:[11520,8640],layerMin:0.02,layerMax:0.15,speedMax:25,flags:['year?','spec?'],src:'anycubic'},
  {id:'anycubic-photon-ultra',brand:'Anycubic',model:'Photon Ultra',year:2021,tech:'Resin',sub:'DLP',vol:[102.4,57.6,165],lcd:null,lcdRes:[1280,720],layerMin:0.01,layerMax:0.15,speedMax:60,src:'anycubic'},
 {id:'artillery-m1-pro',brand:'Artillery',model:'M1 Pro',year:2025,tech:'FDM',vol:[260,260,260],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:320,bedMax:120,speedMax:600,src:'artillery'},
 {id:'artillery-m1-pro-s1',brand:'Artillery',model:'M1 Pro S1',year:2025,tech:'FDM',vol:[260,260,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:320,bedMax:120,speedMax:600,src:'artillery'},
 {id:'artillery-sidewinder-x4-plus',brand:'Artillery',model:'Sidewinder X4 Plus',year:2024,tech:'FDM',vol:[300,300,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'artillery',flags:['spec?']},
 {id:'artillery-sidewinder-x4-pro',brand:'Artillery',model:'Sidewinder X4 Pro',year:2024,tech:'FDM',vol:[240,240,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'artillery'},
 {id:'artillery-sidewinder-x4-pro-s1',brand:'Artillery',model:'Sidewinder X4 Pro S1',year:2025,tech:'FDM',vol:[240,240,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'artillery',flags:['year?','spec?']},
  {id:'bambu-lab-a1',brand:'Bambu Lab',model:'A1',year:2023,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:500,src:'bambulab'},
  {id:'bambu-lab-a1-mini',brand:'Bambu Lab',model:'A1 mini',year:2023,tech:'FDM',vol:[180,180,180],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:80,speedMax:500,src:'bambulab'},
 {id:'bambulab-a2l',brand:'Bambu Lab',model:'A2L',year:2026,tech:'FDM',vol:[330,320,325],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:80,speedMax:500,src:'bambulab'},
  {id:'bambu-lab-h2c',brand:'Bambu Lab',model:'H2C',year:2025,tech:'FDM',vol:[305,320,325],nozzle:[0.4],nozzleOpt:null,nozzleMax:350,bedMax:120,speedMax:1000,flags:['year?'],src:'bambulab'},
  {id:'bambu-lab-h2d',brand:'Bambu Lab',model:'H2D',year:2025,tech:'FDM',vol:[325,320,325],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:1000,nozzles:2,volDual:[300,320,320],src:'bambulab'},
 {id:'bambulab-h2d-pro',brand:'Bambu Lab',model:'H2D Pro',year:2025,tech:'FDM',vol:[350,320,325],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:600,src:'bambulab',flags:['year?','spec?']},
  {id:'bambu-lab-h2s',brand:'Bambu Lab',model:'H2S',year:2025,tech:'FDM',vol:[340,320,340],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:1000,src:'bambulab'},
 {id:'bambulab-h3c',brand:'Bambu Lab',model:'H3C',year:2026,tech:'FDM',vol:[330,320,325],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:1400,src:'bambulab',flags:['spec?']},
  {id:'bambu-lab-p1p',brand:'Bambu Lab',model:'P1P',year:2022,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:500,src:'bambulab'},
  {id:'bambu-lab-p1s',brand:'Bambu Lab',model:'P1S',year:2023,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:500,src:'bambulab'},
  {id:'bambu-lab-p2s',brand:'Bambu Lab',model:'P2S',year:2025,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:110,speedMax:600,src:'bambulab'},
 {id:'bambulab-p3c',brand:'Bambu Lab',model:'P3C',year:2026,tech:'FDM',vol:[256,256,260],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:110,speedMax:1400,src:'bambulab',flags:['spec?']},
  {id:'bambu-lab-x1',brand:'Bambu Lab',model:'X1',year:2022,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:500,src:'bambulab'},
  {id:'bambu-lab-x1-carbon-x1c',brand:'Bambu Lab',model:'X1 Carbon (X1C)',year:2022,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:110,speedMax:500,flags:['spec?'],src:'bambulab'},
  {id:'bambu-lab-x1e',brand:'Bambu Lab',model:'X1E',year:2023,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:320,bedMax:110,speedMax:500,flags:['spec?'],src:'bambulab'},
  {id:'bambu-lab-x2d',brand:'Bambu Lab',model:'X2D',year:2026,tech:'FDM',vol:[256,256,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:120,speedMax:1000,nozzles:2,flags:['year?'],src:'bambulab'},
  {id:'creality-cr-10-se',brand:'Creality',model:'CR-10 SE',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:600,src:'creality'},
  {id:'creality-cr-10-smart',brand:'Creality',model:'CR-10 Smart',year:2021,tech:'FDM',vol:[300,300,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:100,src:'creality'},
  {id:'creality-cr-10-smart-pro',brand:'Creality',model:'CR-10 Smart Pro',year:2021,tech:'FDM',vol:[300,300,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:100,src:'creality'},
  {id:'creality-cr-30-printmill',brand:'Creality',model:'CR-30 PrintMill',year:2021,tech:'FDM',vol:[200,170,null],nozzle:[0.4],nozzleOpt:null,nozzleMax:240,bedMax:100,speedMax:100,belt:true,src:'creality'},
  {id:'creality-cr-m4',brand:'Creality',model:'CR-M4',year:2023,tech:'FDM',vol:[450,450,470],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:120,src:'creality'},
  {id:'creality-ender-2-pro',brand:'Creality',model:'Ender-2 Pro',year:2021,tech:'FDM',vol:[165,165,180],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:80,speedMax:100,src:'creality'},
  {id:'creality-ender-3-max-neo',brand:'Creality',model:'Ender-3 Max Neo',year:2022,tech:'FDM',vol:[300,300,320],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:110,speedMax:120,src:'creality'},
  {id:'creality-ender-3-neo',brand:'Creality',model:'Ender-3 Neo',year:2022,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:120,src:'creality'},
  {id:'creality-ender-3-s1',brand:'Creality',model:'Ender-3 S1',year:2021,tech:'FDM',vol:[220,220,270],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:150,src:'creality'},
  {id:'creality-ender-3-s1-plus',brand:'Creality',model:'Ender-3 S1 Plus',year:2022,tech:'FDM',vol:[300,300,300],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:150,src:'creality'},
  {id:'creality-ender-3-s1-pro',brand:'Creality',model:'Ender-3 S1 Pro',year:2022,tech:'FDM',vol:[220,220,270],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:150,src:'creality'},
  {id:'creality-ender-3-v2-neo',brand:'Creality',model:'Ender-3 V2 Neo',year:2022,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:120,src:'creality'},
  {id:'creality-ender-3-v3',brand:'Creality',model:'Ender-3 V3',year:2024,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:600,src:'creality'},
  {id:'creality-ender-3-v3-ke',brand:'Creality',model:'Ender-3 V3 KE',year:2023,tech:'FDM',vol:[220,220,240],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'creality'},
 {id:'creality-ender-3-v3-mega',brand:'Creality',model:'Ender-3 V3 Mega',year:2026,tech:'FDM',vol:[420,420,420],nozzle:[0.4],nozzleOpt:null,nozzleMax:null,bedMax:null,speedMax:null,src:'creality',flags:['year?','spec?']},
 {id:'creality-ender-3-v3-neo',brand:'Creality',model:'Ender-3 V3 Neo',year:2026,tech:'FDM',vol:[220,220,220],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:null,speedMax:null,src:'creality',flags:['spec?']},
  {id:'creality-ender-3-v3-plus',brand:'Creality',model:'Ender-3 V3 Plus',year:2024,tech:'FDM',vol:[300,300,330],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:600,src:'creality'},
  {id:'creality-ender-3-v3-se',brand:'Creality',model:'Ender-3 V3 SE',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:250,src:'creality'},
  {id:'creality-ender-3-v4',brand:'Creality',model:'Ender-3 V4',year:2025,tech:'FDM',vol:[220,220,235],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'creality'},
  {id:'creality-ender-5-max',brand:'Creality',model:'Ender-5 Max',year:2025,tech:'FDM',vol:[400,400,400],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:700,flags:['year?'],src:'creality'},
  {id:'creality-ender-5-s1',brand:'Creality',model:'Ender-5 S1',year:2022,tech:'FDM',vol:[220,220,280],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:250,src:'creality'},
  {id:'creality-ender-7',brand:'Creality',model:'Ender-7',year:2021,tech:'FDM',vol:[250,250,300],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:250,src:'creality'},
 {id:'creality-halot-r6',brand:'Creality',model:'HALOT R6',year:2025,tech:'Resin',sub:'MSLA',vol:[131,83,160],lcd:null,lcdRes:null,layerMin:null,layerMax:null,speedMax:null,src:'creality',flags:['spec?']},
 {id:'creality-halot-mage-s-14k',brand:'Creality',model:'HALOT-MAGE S 14K',year:2024,tech:'Resin',sub:'MSLA',vol:[223,126,230],lcd:"10.1\" 14K",lcdRes:[13320,5120],layerMin:null,layerMax:null,speedMax:null,src:'creality',flags:['spec?']},
 {id:'creality-halot-x1',brand:'Creality',model:'HALOT-X1',year:2025,tech:'Resin',sub:'MSLA',vol:[212,118,200],lcd:null,lcdRes:null,layerMin:null,layerMax:null,speedMax:null,src:'creality',flags:['spec?']},
  {id:'creality-hi',brand:'Creality',model:'Hi',year:2025,tech:'FDM',vol:[260,260,300],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'creality'},
  {id:'creality-k1',brand:'Creality',model:'K1',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:600,src:'creality'},
  {id:'creality-k1-max',brand:'Creality',model:'K1 Max',year:2023,tech:'FDM',vol:[300,300,300],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:600,flags:['spec?'],src:'creality'},
  {id:'creality-k1-se',brand:'Creality',model:'K1 SE',year:2024,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:600,src:'creality'},
  {id:'creality-k1c',brand:'Creality',model:'K1C',year:2024,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:600,flags:['spec?'],src:'creality'},
  {id:'creality-k2',brand:'Creality',model:'K2',year:2025,tech:'FDM',vol:[260,260,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:600,src:'creality'},
  {id:'creality-k2-plus',brand:'Creality',model:'K2 Plus',year:2024,tech:'FDM',vol:[350,350,350],nozzle:[0.4],nozzleOpt:null,nozzleMax:350,bedMax:120,speedMax:600,src:'creality'},
  {id:'creality-k2-pro',brand:'Creality',model:'K2 Pro',year:2025,tech:'FDM',vol:[300,300,300],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:600,src:'creality'},
  {id:'creality-k2-se',brand:'Creality',model:'K2 SE',year:2025,tech:'FDM',vol:[220,215,245],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'creality'},
 {id:'creality-k3',brand:'Creality',model:'K3',year:2026,tech:'FDM',vol:[260,260,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:null,bedMax:null,speedMax:null,src:'creality',flags:['year?','spec?']},
 {id:'creality-sparkx-i7',brand:'Creality',model:'SPARKX i7',year:2026,tech:'FDM',vol:[260,260,255],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:500,src:'creality'},
 {id:'elegoo-centauri-2',brand:'Elegoo',model:'Centauri 2',year:2026,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:320,bedMax:110,speedMax:500,src:'elegoo',flags:['spec?']},
 {id:'elegoo-centauri-carbon',brand:'Elegoo',model:'Centauri Carbon',year:2025,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:320,bedMax:110,speedMax:500,src:'elegoo',flags:['spec?']},
 {id:'elegoo-centauri-carbon-2',brand:'Elegoo',model:'Centauri Carbon 2',year:2026,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:110,speedMax:500,src:'elegoo'},
 {id:'elegoo-centauri-carbon-2-emoji-combo',brand:'Elegoo',model:'Centauri Carbon 2',year:2026,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:110,speedMax:500,note:'CANVAS 4-colour printing module',src:'elegoo'},
  {id:'elegoo-jupiter',brand:'Elegoo',model:'Jupiter',year:2022,tech:'Resin',sub:'MSLA',vol:[277.848,156.264,300],lcd:"12.8\" 6K",lcdRes:[5448,3064],layerMin:0.01,layerMax:0.2,speedMax:70,flags:['year?'],src:'elegoo'},
  {id:'elegoo-jupiter-2',brand:'Elegoo',model:'Jupiter 2',year:2026,tech:'Resin',sub:'MSLA',vol:[302.4,161.98,300],lcd:"14\" 16K",lcdRes:[15120,6230],layerMin:0.01,layerMax:0.2,speedMax:90,flags:['year?'],src:'elegoo'},
  {id:'elegoo-jupiter-se',brand:'Elegoo',model:'Jupiter SE',year:2023,tech:'Resin',sub:'MSLA',vol:[277.848,156.264,300],lcd:"12.8\" 6K",lcdRes:[5448,3064],layerMin:0.01,layerMax:0.2,speedMax:null,src:'elegoo'},
  {id:'elegoo-mars-3',brand:'Elegoo',model:'Mars 3',year:2021,tech:'Resin',sub:'MSLA',vol:[143.43,89.6,175],lcd:"6.6\" 4K",lcdRes:[4098,2560],layerMin:0.01,layerMax:0.2,speedMax:50,flags:['year?'],src:'elegoo'},
  {id:'elegoo-mars-3-pro',brand:'Elegoo',model:'Mars 3 Pro',year:2022,tech:'Resin',sub:'MSLA',vol:[143.43,89.6,175],lcd:"6.6\" 4K",lcdRes:[4098,2560],layerMin:0.01,layerMax:0.2,speedMax:50,src:'elegoo'},
  {id:'elegoo-mars-4',brand:'Elegoo',model:'Mars 4',year:2023,tech:'Resin',sub:'MSLA',vol:[153.36,77.76,175],lcd:"7\" 9K",lcdRes:[8520,4320],layerMin:0.01,layerMax:0.2,speedMax:70,src:'elegoo'},
  {id:'elegoo-mars-4-dlp',brand:'Elegoo',model:'Mars 4 DLP',year:2023,tech:'Resin',sub:'DLP',vol:[132.8,74.7,150],lcd:null,lcdRes:[2560,1440],layerMin:null,layerMax:null,speedMax:null,src:'elegoo'},
  {id:'elegoo-mars-4-max',brand:'Elegoo',model:'Mars 4 Max',year:2023,tech:'Resin',sub:'MSLA',vol:[195.84,122.4,150],lcd:"9.1\" 6K",lcdRes:[5760,3600],layerMin:0.01,layerMax:0.2,speedMax:70,src:'elegoo'},
  {id:'elegoo-mars-4-ultra',brand:'Elegoo',model:'Mars 4 Ultra',year:2023,tech:'Resin',sub:'MSLA',vol:[153.36,77.76,165],lcd:"7\" 9K",lcdRes:[8520,4320],layerMin:0.01,layerMax:0.2,speedMax:150,src:'elegoo'},
  {id:'elegoo-mars-5',brand:'Elegoo',model:'Mars 5',year:2024,tech:'Resin',sub:'MSLA',vol:[143.43,89.6,150],lcd:"6.6\" 4K",lcdRes:[4098,2560],layerMin:0.01,layerMax:0.2,speedMax:70,src:'elegoo'},
  {id:'elegoo-mars-5-ultra',brand:'Elegoo',model:'Mars 5 Ultra',year:2024,tech:'Resin',sub:'MSLA',vol:[153.36,77.76,165],lcd:"7\" 9K",lcdRes:[8520,4320],layerMin:0.01,layerMax:0.2,speedMax:150,src:'elegoo'},
 {id:'elegoo-neptune-3-max',brand:'Elegoo',model:'Neptune 3 Max',year:2022,tech:'FDM',vol:[420,420,500],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:260,bedMax:100,speedMax:180,src:'elegoo'},
 {id:'elegoo-neptune-3-plus',brand:'Elegoo',model:'Neptune 3 Plus',year:2022,tech:'FDM',vol:[320,320,400],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:260,bedMax:100,speedMax:180,src:'elegoo'},
 {id:'elegoo-neptune-3-pro',brand:'Elegoo',model:'Neptune 3 Pro',year:2022,tech:'FDM',vol:[225,225,280],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:260,bedMax:100,speedMax:180,src:'elegoo'},
 {id:'elegoo-neptune-4',brand:'Elegoo',model:'Neptune 4',year:2023,tech:'FDM',vol:[225,225,265],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:500,src:'elegoo'},
 {id:'elegoo-neptune-4-max',brand:'Elegoo',model:'Neptune 4 Max',year:2023,tech:'FDM',vol:[420,420,480],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:85,speedMax:500,src:'elegoo'},
 {id:'elegoo-neptune-4-plus',brand:'Elegoo',model:'Neptune 4 Plus',year:2023,tech:'FDM',vol:[320,320,385],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'elegoo'},
 {id:'elegoo-neptune-4-pro',brand:'Elegoo',model:'Neptune 4 Pro',year:2023,tech:'FDM',vol:[225,225,265],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:500,src:'elegoo'},
 {id:'elegoo-orangestorm-giga',brand:'Elegoo',model:'OrangeStorm Giga',year:2024,tech:'FDM',vol:[800,800,1000],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:null,src:'elegoo',flags:['spec?']},
  {id:'elegoo-saturn-2-8k',brand:'Elegoo',model:'Saturn 2 (8K)',year:2022,tech:'Resin',sub:'MSLA',vol:[218.88,123.12,250],lcd:"10\" 8K",lcdRes:[7680,4320],layerMin:0.01,layerMax:0.2,speedMax:70,src:'elegoo'},
  {id:'elegoo-saturn-3',brand:'Elegoo',model:'Saturn 3',year:2023,tech:'Resin',sub:'MSLA',vol:[218.88,122.88,250],lcd:"10\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.2,speedMax:70,src:'elegoo'},
  {id:'elegoo-saturn-3-ultra',brand:'Elegoo',model:'Saturn 3 Ultra',year:2023,tech:'Resin',sub:'MSLA',vol:[218.88,122.88,260],lcd:"10\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.2,speedMax:150,src:'elegoo'},
  {id:'elegoo-saturn-4',brand:'Elegoo',model:'Saturn 4',year:2024,tech:'Resin',sub:'MSLA',vol:[218.88,122.88,220],lcd:"10\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.2,speedMax:70,src:'elegoo'},
  {id:'elegoo-saturn-4-ultra',brand:'Elegoo',model:'Saturn 4 Ultra',year:2024,tech:'Resin',sub:'MSLA',vol:[218.88,122.88,220],lcd:"10\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.2,speedMax:150,src:'elegoo'},
  {id:'elegoo-saturn-4-ultra-16k',brand:'Elegoo',model:'Saturn 4 Ultra 16K',year:2025,tech:'Resin',sub:'MSLA',vol:[211.68,118.37,220],lcd:"10\" 16K",lcdRes:[15120,6230],layerMin:0.01,layerMax:0.2,speedMax:150,src:'elegoo'},
  {id:'elegoo-saturn-s',brand:'Elegoo',model:'Saturn S',year:2021,tech:'Resin',sub:'MSLA',vol:[192,120,200],lcd:"8.9\" 4K",lcdRes:[3840,2400],layerMin:0.01,layerMax:0.2,speedMax:null,src:'elegoo'},
  {id:'eos-formiga-p-110-velocis',brand:'EOS',model:'Formiga P 110 Velocis',year:2018,tech:'Specialist',sub:'SLS',vol:[200,250,330],layerMin:0.06,layerMax:0.12,speedMax:null,note:'30 W CO2 laser · PA 12 powders',flags:['year?'],src:'eos'},
  {id:'eos-m-290',brand:'EOS',model:'M 290',year:2014,tech:'Specialist',sub:'DMLS',vol:[250,250,325],layerMin:0.02,layerMax:0.02,speedMax:null,note:'400 W Yb-fibre laser · metal powders',src:'eos'},
  {id:'eos-m-400-4',brand:'EOS',model:'M 400-4',year:2016,tech:'Specialist',sub:'DMLS',vol:[400,400,400],layerMin:null,layerMax:null,speedMax:null,note:'4 × 400 W Yb-fibre lasers · metal powders',src:'eos'},
 {id:'eryone-er-20',brand:'Eryone',model:'ER-20',year:2021,tech:'FDM',vol:[250,220,200],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:100,flags:['year?','spec?'],src:'eryone'},
 {id:'eryone-star-one',brand:'Eryone',model:'Star One',year:2022,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:100,speedMax:180,flags:['year?'],src:'eryone'},
 {id:'eryone-thinker-se',brand:'Eryone',model:'Thinker SE',year:2019,tech:'FDM',vol:[300,300,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:100,speedMax:145,flags:['year?'],src:'eryone'},
 {id:'eryone-thinker-x400',brand:'Eryone',model:'Thinker X400',year:2025,tech:'FDM',vol:[400,400,400],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8,1.0],nozzleMax:300,bedMax:120,speedMax:500,flags:['spec?'],src:'eryone'},
 {id:'flashforge-ad5x',brand:'FlashForge',model:'AD5X',year:2025,tech:'FDM',vol:[220,220,220],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:300,bedMax:110,speedMax:600,src:'flashforge'},
  {id:'flashforge-adventurer-4',brand:'FlashForge',model:'Adventurer 4',year:2021,tech:'FDM',vol:[220,200,250],nozzle:[0.4],nozzleOpt:[0.3,0.6],nozzleMax:265,bedMax:110,speedMax:150,src:'flashforge'},
  {id:'flashforge-adventurer-4-pro',brand:'FlashForge',model:'Adventurer 4 Pro',year:2023,tech:'FDM',vol:[220,200,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:265,bedMax:null,speedMax:300,src:'flashforge'},
  {id:'flashforge-adventurer-5m',brand:'FlashForge',model:'Adventurer 5M',year:2023,tech:'FDM',vol:[220,220,220],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:280,bedMax:100,speedMax:600,src:'flashforge'},
  {id:'flashforge-adventurer-5m-pro',brand:'FlashForge',model:'Adventurer 5M Pro',year:2023,tech:'FDM',vol:[220,220,220],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:280,bedMax:100,speedMax:600,src:'flashforge'},
  {id:'flashforge-adventurer-5x-ad5x',brand:'FlashForge',model:'Adventurer 5X (AD5X)',year:2025,tech:'FDM',vol:[220,220,220],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:300,src:'flashforge'},
  {id:'flashforge-creator-4a',brand:'FlashForge',model:'Creator 4A',year:2021,tech:'FDM',vol:[400,350,500],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:320,bedMax:130,speedMax:200,idex:true,src:'flashforge'},
  {id:'flashforge-creator-4s',brand:'FlashForge',model:'Creator 4S',year:2022,tech:'FDM',vol:[400,350,500],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:360,bedMax:130,speedMax:200,idex:true,src:'flashforge'},
  {id:'flashforge-creator-5',brand:'FlashForge',model:'Creator 5',year:2026,tech:'FDM',vol:[256,256,256],nozzle:null,nozzleOpt:null,nozzleMax:320,bedMax:120,speedMax:300,flags:['year?'],src:'flashforge'},
  {id:'flashforge-creator-5-pro',brand:'FlashForge',model:'Creator 5 Pro',year:2025,tech:'FDM',vol:[256,256,256],nozzle:null,nozzleOpt:null,nozzleMax:320,bedMax:120,speedMax:300,flags:['year?'],src:'flashforge'},
  {id:'flashforge-guider-3',brand:'FlashForge',model:'Guider 3',year:2022,tech:'FDM',vol:[300,250,340],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:320,bedMax:110,speedMax:250,src:'flashforge'},
  {id:'flashforge-guider-3-plus',brand:'FlashForge',model:'Guider 3 Plus',year:2022,tech:'FDM',vol:[350,350,600],nozzle:[0.4],nozzleOpt:null,nozzleMax:320,bedMax:120,speedMax:250,src:'flashforge'},
  {id:'flashforge-guider-3-ultra',brand:'FlashForge',model:'Guider 3 Ultra',year:2024,tech:'FDM',vol:[330,330,600],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:350,bedMax:120,speedMax:250,flags:['spec?'],src:'flashforge'},
 {id:'flsun-s1',brand:'FLSUN',model:'S1',year:2024,tech:'FDM',vol:[320,320,430],nozzle:[0.4],nozzleOpt:null,nozzleMax:350,bedMax:120,speedMax:1200,src:'flsun'},
 {id:'flsun-s1-pro',brand:'FLSUN',model:'S1 Pro',year:2024,tech:'FDM',vol:[320,320,430],nozzle:[0.4],nozzleOpt:null,nozzleMax:350,bedMax:120,speedMax:1200,src:'flsun'},
 {id:'flsun-super-racer',brand:'FLSUN',model:'Super Racer',year:2021,tech:'FDM',vol:[260,260,330],nozzle:[0.4],nozzleOpt:null,nozzleMax:240,bedMax:100,speedMax:200,flags:['spec?'],src:'flsun'},
 {id:'flsun-t1',brand:'FLSUN',model:'T1',year:2023,tech:'FDM',vol:[260,260,330],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:1000,src:'flsun'},
 {id:'flsun-t1-max',brand:'FLSUN',model:'T1 Max',year:2025,tech:'FDM',vol:[300,300,297],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:1000,src:'flsun'},
 {id:'flsun-t1-pro',brand:'FLSUN',model:'T1 Pro',year:2024,tech:'FDM',vol:[260,260,330],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:1000,src:'flsun'},
 {id:'flsun-v2-max',brand:'FLSUN',model:'V2 Max',year:2025,tech:'FDM',vol:[340,340,390],nozzle:null,nozzleOpt:null,nozzleMax:350,bedMax:null,speedMax:null,src:'flsun',flags:['year?','spec?']},
 {id:'flsun-v400-max',brand:'FLSUN',model:'V400 Max',year:2025,tech:'FDM',vol:[500,500,480],nozzle:[0.4],nozzleOpt:[0.8],nozzleMax:350,bedMax:100,speedMax:600,src:'flsun'},
  {id:'formlabs-form-3-plus',brand:'Formlabs',model:'Form 3+',year:2021,tech:'Resin',sub:'SLA',vol:[145,145,185],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.3,speedMax:null,src:'formlabs'},
  {id:'formlabs-form-3b-plus',brand:'Formlabs',model:'Form 3B+',year:2021,tech:'Resin',sub:'SLA',vol:[145,145,185],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.3,speedMax:null,src:'formlabs'},
  {id:'formlabs-form-4',brand:'Formlabs',model:'Form 4',year:2024,tech:'Resin',sub:'MSLA',vol:[200,125,210],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.2,speedMax:100,note:"MSLA (LFD) · 50 µm pixel",src:'formlabs'},
  {id:'formlabs-form-4b',brand:'Formlabs',model:'Form 4B',year:2024,tech:'Resin',sub:'MSLA',vol:[200,125,210],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.2,speedMax:100,note:"MSLA (LFD) · 50 µm pixel",src:'formlabs'},
  {id:'formlabs-form-4bl',brand:'Formlabs',model:'Form 4BL',year:2024,tech:'Resin',sub:'MSLA',vol:[353,196,350],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.2,speedMax:80,note:"MSLA (LFD) · 46 µm pixel",flags:['spec?'],src:'formlabs'},
  {id:'formlabs-form-4l',brand:'Formlabs',model:'Form 4L',year:2024,tech:'Resin',sub:'MSLA',vol:[353,196,350],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.2,speedMax:80,note:"MSLA (LFD) · 46 µm pixel",flags:['spec?'],src:'formlabs'},
  {id:'formlabs-fuse-1-plus-30w',brand:'Formlabs',model:'Fuse 1+ 30W',year:2022,tech:'Specialist',sub:'SLS',vol:[165,165,300],layerMin:0.11,layerMax:0.11,speedMax:null,note:'30 W ytterbium fibre laser · PA 12 powders',src:'formlabs'},
 {id:'formlabs-fuse-x1',brand:'Formlabs',model:'Fuse X1',year:2026,tech:'Specialist',sub:'SLS',vol:[330,330,565],layerMin:0.11,layerMax:0.11,speedMax:null,note:'120 W ytterbium fibre laser · PA 12 powders',src:'formlabs',flags:['year?']},
 {id:'geeetech-a10',brand:'Geeetech',model:'A10',year:2018,tech:'FDM',vol:[220,220,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:100,speedMax:60,flags:['year?'],src:'geeetech'},
 {id:'geeetech-a10m',brand:'Geeetech',model:'A10M',year:2018,tech:'FDM',vol:[220,220,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:100,speedMax:180,src:'geeetech'},
 {id:'geeetech-a20',brand:'Geeetech',model:'A20',year:2018,tech:'FDM',vol:[250,250,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:100,speedMax:60,flags:['year?','spec?'],src:'geeetech'},
 {id:'geeetech-a20m',brand:'Geeetech',model:'A20M',year:2018,tech:'FDM',vol:[255,255,255],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:100,speedMax:180,src:'geeetech'},
 {id:'geeetech-a30',brand:'Geeetech',model:'A30',year:2017,tech:'FDM',vol:[320,320,420],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:110,speedMax:110,src:'geeetech'},
 {id:'geeetech-m1',brand:'Geeetech',model:'M1',year:2025,tech:'FDM',vol:[100,110,100],nozzle:[0.4],nozzleOpt:null,nozzleMax:230,bedMax:60,speedMax:250,src:'geeetech'},
 {id:'geeetech-m1s',brand:'Geeetech',model:'M1S',year:2025,tech:'FDM',vol:[100,110,100],nozzle:[0.4],nozzleOpt:null,nozzleMax:230,bedMax:60,speedMax:250,src:'geeetech'},
 {id:'geeetech-mizar-m',brand:'Geeetech',model:'Mizar M',year:2022,tech:'FDM',vol:[255,255,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:110,speedMax:150,src:'geeetech'},
 {id:'geeetech-mizar-pro',brand:'Geeetech',model:'Mizar Pro',year:2022,tech:'FDM',vol:[220,220,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:110,speedMax:150,src:'geeetech'},
 {id:'geeetech-mizar-s',brand:'Geeetech',model:'Mizar S',year:2022,tech:'FDM',vol:[255,255,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:110,speedMax:150,src:'geeetech'},
 {id:'geeetech-thunder',brand:'Geeetech',model:'Thunder',year:2022,tech:'FDM',vol:[250,250,260],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:250,bedMax:110,speedMax:300,src:'geeetech'},
 {id:'heygears-reflex-2',brand:'HeyGears',model:'Reflex 2',year:2025,tech:'Resin',sub:'MSLA',vol:[230,144,230],lcd:null,lcdRes:null,layerMin:null,layerMax:null,speedMax:null,src:'heygears',flags:['spec?']},
 {id:'heygears-reflex-rs-turbo',brand:'HeyGears',model:'Reflex RS Turbo',year:2025,tech:'Resin',sub:'MSLA',vol:[222,122,228],lcd:"8K",lcdRes:[7680,4320],layerMin:null,layerMax:null,speedMax:null,src:'heygears',flags:['spec?']},
  {id:'heygears-ultracraft-reflex',brand:'HeyGears',model:'UltraCraft Reflex',year:2022,tech:'Resin',sub:'MSLA',vol:[192,121,220],lcd:"9.25\" 6K",lcdRes:[5760,3600],layerMin:0.03,layerMax:null,speedMax:27,src:'heygears'},
  {id:'heygears-ultracraft-reflex-rs',brand:'HeyGears',model:'UltraCraft Reflex RS',year:2024,tech:'Resin',sub:'MSLA',vol:[222,122,230],lcd:"10.3\" 8K",lcdRes:null,layerMin:0.03,layerMax:0.15,speedMax:null,flags:['spec?'],src:'heygears'},
  {id:'heygears-ultracraft-reflex-rs-turbo',brand:'HeyGears',model:'UltraCraft Reflex RS Turbo',year:2025,tech:'Resin',sub:'MSLA',vol:[222,122,228],lcd:"10.3\" 8K",lcdRes:null,layerMin:0.03,layerMax:0.1,speedMax:null,src:'heygears'},
  {id:'hp-jet-fusion-5200',brand:'HP',model:'Jet Fusion 5200',year:2019,tech:'Specialist',sub:'MJF',vol:[380,284,380],layerMin:0.08,layerMax:0.08,speedMax:null,note:'1200 dpi · PA 11 / PA 12',src:'hp'},
  {id:'hp-jet-fusion-5600',brand:'HP',model:'Jet Fusion 5600',year:2023,tech:'Specialist',sub:'MJF',vol:[380,284,380],layerMin:0.09,layerMax:0.09,speedMax:null,note:'1200 dpi · PA 12',src:'hp'},
 {id:'longer-lk10',brand:'Longer',model:'LK10',year:2026,tech:'FDM',vol:[225,225,265],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:500,src:'longer',flags:['spec?']},
 {id:'longer-lk10-plus',brand:'Longer',model:'LK10 Plus',year:2026,tech:'FDM',vol:[320,320,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:500,src:'longer',flags:['spec?']},
 {id:'longer-lk5-pro',brand:'Longer',model:'LK5 Pro',year:2021,tech:'FDM',vol:[300,300,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:250,bedMax:100,speedMax:120,src:'longer',flags:['year?','spec?']},
 {id:'mingda-magician-max2',brand:'Mingda',model:'Magician Max2',year:2023,tech:'FDM',vol:[320,320,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:110,speedMax:200,flags:['spec?'],src:'mingda'},
 {id:'mingda-magician-pro2',brand:'Mingda',model:'Magician Pro2',year:2023,tech:'FDM',vol:[400,400,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:110,speedMax:200,flags:['spec?'],src:'mingda'},
 {id:'mingda-magician-x2',brand:'Mingda',model:'Magician X2',year:2023,tech:'FDM',vol:[230,230,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:110,speedMax:200,src:'mingda'},
  {id:'peopoly-phenom-forge',brand:'Peopoly',model:'Phenom Forge',year:2022,tech:'Resin',sub:'MSLA',vol:[288,162,350],lcd:"13.3\" 6K",lcdRes:[5448,3064],layerMin:0.02,layerMax:0.1,speedMax:null,src:'peopoly'},
  {id:'peopoly-phenom-prime',brand:'Peopoly',model:'Phenom Prime',year:2021,tech:'Resin',sub:'MSLA',vol:[276,155,400],lcd:null,lcdRes:[5484,3020],layerMin:null,layerMax:null,speedMax:null,src:'peopoly'},
 {id:'peopoly-phenom-xxl-v2',brand:'Peopoly',model:'Phenom XXL V2',year:2022,tech:'Resin',sub:'MSLA',vol:[527,296,550],lcd:"4K",lcdRes:[3840,2160],layerMin:null,layerMax:null,speedMax:null,src:'peopoly'},
 {id:'phrozen-arco',brand:'Phrozen',model:'Arco',year:2025,tech:'FDM',vol:[300,300,300],nozzle:[0.4],nozzleOpt:null,nozzleMax:null,bedMax:null,speedMax:null,src:'phrozen',flags:['spec?']},
  {id:'phrozen-sonic-mega-8k',brand:'Phrozen',model:'Sonic Mega 8K',year:2021,tech:'Resin',sub:'MSLA',vol:[330,185,400],lcd:"15\" 8K",lcdRes:[7680,4320],layerMin:0.01,layerMax:0.3,speedMax:null,src:'phrozen'},
  {id:'phrozen-sonic-mega-8k-s',brand:'Phrozen',model:'Sonic Mega 8K S',year:2023,tech:'Resin',sub:'MSLA',vol:[330,185,300],lcd:"15\" 8K",lcdRes:[7680,4320],layerMin:0.01,layerMax:0.3,speedMax:null,src:'phrozen'},
  {id:'phrozen-sonic-mega-8k-v2',brand:'Phrozen',model:'Sonic Mega 8K V2',year:2024,tech:'Resin',sub:'MSLA',vol:[330,185,400],lcd:"15\" 8K",lcdRes:[7680,4320],layerMin:0.01,layerMax:0.3,speedMax:null,flags:['year?'],src:'phrozen'},
  {id:'phrozen-sonic-mighty-12k',brand:'Phrozen',model:'Sonic Mighty 12K',year:2023,tech:'Resin',sub:'MSLA',vol:[218.88,123.12,235],lcd:"10.1\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.3,speedMax:null,src:'phrozen'},
  {id:'phrozen-sonic-mighty-4k',brand:'Phrozen',model:'Sonic Mighty 4K',year:2021,tech:'Resin',sub:'MSLA',vol:[200,125,220],lcd:"9.3\" 4K",lcdRes:[3840,2400],layerMin:0.01,layerMax:0.3,speedMax:null,src:'phrozen'},
  {id:'phrozen-sonic-mighty-8k',brand:'Phrozen',model:'Sonic Mighty 8K',year:2022,tech:'Resin',sub:'MSLA',vol:[218,123,235],lcd:"10\" 8K",lcdRes:[7680,4320],layerMin:0.01,layerMax:0.3,speedMax:70,src:'phrozen'},
  {id:'phrozen-sonic-mighty-revo-14k',brand:'Phrozen',model:'Sonic Mighty Revo 14K',year:2024,tech:'Resin',sub:'MSLA',vol:[223.78,126.98,235],lcd:"10.1\" 14K",lcdRes:[13320,5120],layerMin:0.01,layerMax:0.3,speedMax:null,src:'phrozen'},
  {id:'phrozen-sonic-mighty-revo-16k',brand:'Phrozen',model:'Sonic Mighty Revo 16K',year:2025,tech:'Resin',sub:'MSLA',vol:[211.68,118.37,235],lcd:"10.1\" 16K",lcdRes:[15120,6230],layerMin:0.01,layerMax:0.2,speedMax:null,flags:['year?'],src:'phrozen'},
  {id:'phrozen-sonic-mighty-revo-16k-max',brand:'Phrozen',model:'Sonic Mighty Revo 16K MAX',year:2026,tech:'Resin',sub:'MSLA',vol:[302.4,161.98,300],lcd:"14\" 16K",lcdRes:[15104,6230],layerMin:0.01,layerMax:0.2,speedMax:null,flags:['year?'],src:'phrozen'},
  {id:'phrozen-sonic-mini-8k',brand:'Phrozen',model:'Sonic Mini 8K',year:2022,tech:'Resin',sub:'MSLA',vol:[165,72,180],lcd:"7.1\" 8K",lcdRes:[7500,3240],layerMin:0.01,layerMax:0.3,speedMax:80,src:'phrozen'},
  {id:'phrozen-sonic-mini-8k-s',brand:'Phrozen',model:'Sonic Mini 8K S',year:2023,tech:'Resin',sub:'MSLA',vol:[165,72,170],lcd:"7.1\" 8K",lcdRes:[7536,3240],layerMin:0.01,layerMax:0.3,speedMax:80,src:'phrozen'},
 {id:'prusa-core-one-plus',brand:'Prusa',model:'CORE One+',year:2026,tech:'FDM',vol:[250,220,270],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:290,bedMax:120,speedMax:500,src:'prusa',flags:['year?']},
  {id:'prusa-original-prusa-mk4',brand:'Prusa',model:'Original Prusa MK4',year:2023,tech:'FDM',vol:[250,210,220],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
  {id:'prusa-original-prusa-mk4s',brand:'Prusa',model:'Original Prusa MK4S',year:2024,tech:'FDM',vol:[250,210,220],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
  {id:'prusa-original-prusa-xl',brand:'Prusa',model:'Original Prusa XL',year:2023,tech:'FDM',vol:[360,360,360],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
  {id:'prusa-core-one',brand:'Prusa',model:'Prusa CORE One',year:2025,tech:'FDM',vol:[250,220,270],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
  {id:'prusa-core-one-l',brand:'Prusa',model:'Prusa CORE One L',year:2025,tech:'FDM',vol:[300,300,330],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
  {id:'prusa-core-one-l-plus',brand:'Prusa',model:'Prusa CORE One L+',year:2026,tech:'FDM',vol:[300,300,330],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,flags:['year?'],src:'prusa'},
  {id:'prusa-core-one-plus-gen-2',brand:'Prusa',model:'Prusa CORE One+ (Gen 2)',year:2026,tech:'FDM',vol:[250,220,270],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,flags:['year?'],src:'prusa'},
  {id:'prusa-xl-plus',brand:'Prusa',model:'Prusa XL+',year:2026,tech:'FDM',vol:[360,360,360],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:115,speedMax:null,flags:['year?'],src:'prusa'},
  {id:'qidi-max4',brand:'QIDI',model:'Max4',year:2026,tech:'FDM',vol:[390,390,340],nozzle:null,nozzleOpt:null,nozzleMax:370,bedMax:120,speedMax:800,flags:['year?'],src:'qidi'},
 {id:'qidi-plus-5',brand:'QIDI',model:'Plus 5',year:2025,tech:'FDM',vol:[320,320,300],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:370,bedMax:120,speedMax:600,src:'qidi'},
  {id:'qidi-plus4',brand:'QIDI',model:'Plus4',year:2024,tech:'FDM',vol:[305,305,280],nozzle:null,nozzleOpt:null,nozzleMax:370,bedMax:120,speedMax:600,src:'qidi'},
  {id:'qidi-plus5',brand:'QIDI',model:'Plus5',year:2026,tech:'FDM',vol:[320,320,300],nozzle:null,nozzleOpt:null,nozzleMax:370,bedMax:120,speedMax:600,flags:['year?'],src:'qidi'},
  {id:'qidi-q1-pro',brand:'QIDI',model:'Q1 Pro',year:2024,tech:'FDM',vol:[245,245,240],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:600,src:'qidi'},
  {id:'qidi-q2',brand:'QIDI',model:'Q2',year:2025,tech:'FDM',vol:[270,270,256],nozzle:null,nozzleOpt:null,nozzleMax:370,bedMax:120,speedMax:600,src:'qidi'},
  {id:'qidi-q2c',brand:'QIDI',model:'Q2C',year:2026,tech:'FDM',vol:[270,270,256],nozzle:null,nozzleOpt:null,nozzleMax:370,bedMax:120,speedMax:600,flags:['year?'],src:'qidi'},
  {id:'qidi-x-max-3',brand:'QIDI',model:'X-Max 3',year:2023,tech:'FDM',vol:[325,325,315],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:600,src:'qidi'},
  {id:'qidi-x-plus-3',brand:'QIDI',model:'X-Plus 3',year:2023,tech:'FDM',vol:[280,280,270],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:600,src:'qidi'},
  {id:'qidi-x-smart-3',brand:'QIDI',model:'X-Smart 3',year:2023,tech:'FDM',vol:[175,180,170],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:120,speedMax:500,src:'qidi'},
  {id:'sovol-sv06',brand:'Sovol',model:'SV06',year:2022,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:150,src:'sovol'},
  {id:'sovol-sv06-ace',brand:'Sovol',model:'SV06 ACE',year:2024,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:null,speedMax:600,src:'sovol'},
  {id:'sovol-sv06-plus',brand:'Sovol',model:'SV06 Plus',year:2023,tech:'FDM',vol:[300,300,340],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:150,src:'sovol'},
  {id:'sovol-sv06-plus-ace',brand:'Sovol',model:'SV06 Plus ACE',year:2024,tech:'FDM',vol:[300,300,350],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:500,src:'sovol'},
  {id:'sovol-sv07',brand:'Sovol',model:'SV07',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'sovol'},
  {id:'sovol-sv07-plus',brand:'Sovol',model:'SV07 Plus',year:2023,tech:'FDM',vol:[300,300,350],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'sovol'},
  {id:'sovol-sv08',brand:'Sovol',model:'SV08',year:2024,tech:'FDM',vol:[350,350,345],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:700,src:'sovol'},
  {id:'sovol-sv08-max',brand:'Sovol',model:'SV08 Max',year:2025,tech:'FDM',vol:[500,500,500],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:700,src:'sovol'},
 {id:'sovol-zero',brand:'Sovol',model:'Zero',year:2025,tech:'FDM',vol:[152,152,153],nozzle:[0.4],nozzleOpt:null,nozzleMax:350,bedMax:120,speedMax:1200,src:'sovol',flags:['spec?']},
 {id:'tronxy-crux-1',brand:'Tronxy',model:'Crux 1',year:2022,tech:'FDM',vol:[180,180,180],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:110,speedMax:150,src:'tronxy'},
 {id:'tronxy-crux-1s',brand:'Tronxy',model:'Crux 1S',year:2025,tech:'FDM',vol:[180,180,180],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:110,speedMax:300,src:'tronxy'},
 {id:'tronxy-gemini-s',brand:'Tronxy',model:'Gemini S',year:2021,tech:'FDM',vol:[300,300,390],nozzle:[0.4],nozzleOpt:null,nozzleMax:270,bedMax:null,speedMax:150,src:'tronxy',flags:['year?','spec?']},
 {id:'tronxy-veho-4',brand:'Tronxy',model:'VEHO 4',year:2025,tech:'FDM',vol:[400,400,400],nozzle:null,nozzleOpt:null,nozzleMax:320,bedMax:100,speedMax:700,src:'tronxy',flags:['year?']},
 {id:'tronxy-veho-500-pro',brand:'Tronxy',model:'VEHO 500 Pro',year:2024,tech:'FDM',vol:[500,500,500],nozzle:null,nozzleOpt:null,nozzleMax:320,bedMax:100,speedMax:300,src:'tronxy',flags:['year?']},
 {id:'tronxy-veho-600-pro-v3',brand:'Tronxy',model:'VEHO 600 Pro V3',year:2025,tech:'FDM',vol:[600,600,600],nozzle:null,nozzleOpt:null,nozzleMax:320,bedMax:100,speedMax:300,src:'tronxy',flags:['year?','spec?']},
 {id:'tronxy-veho-800-pro',brand:'Tronxy',model:'VEHO 800 Pro',year:2024,tech:'FDM',vol:[800,800,800],nozzle:null,nozzleOpt:null,nozzleMax:320,bedMax:110,speedMax:300,src:'tronxy',flags:['year?','spec?']},
 {id:'tronxy-x5sa',brand:'Tronxy',model:'X5SA',year:2019,tech:'FDM',vol:[330,330,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:100,speedMax:100,src:'tronxy',flags:['year?']},
 {id:'tronxy-x5sa-400',brand:'Tronxy',model:'X5SA 400',year:2020,tech:'FDM',vol:[400,400,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:100,speedMax:100,src:'tronxy',flags:['year?']},
 {id:'tronxy-x5sa-400-pro',brand:'Tronxy',model:'X5SA 400 Pro',year:2020,tech:'FDM',vol:[400,400,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:100,speedMax:100,src:'tronxy',flags:['year?']},
 {id:'tronxy-x5sa-500-pro',brand:'Tronxy',model:'X5SA 500 Pro',year:2020,tech:'FDM',vol:[500,500,600],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:100,src:'tronxy',flags:['year?','spec?']},
 {id:'tronxy-x5sa-600',brand:'Tronxy',model:'X5SA 600',year:2020,tech:'FDM',vol:[600,600,600],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:null,speedMax:150,src:'tronxy',flags:['year?','spec?']},
 {id:'tronxy-x5sa-pro',brand:'Tronxy',model:'X5SA Pro',year:2020,tech:'FDM',vol:[330,330,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:100,speedMax:100,src:'tronxy',flags:['year?']},
 {id:'tronxy-xy-2-pro',brand:'Tronxy',model:'XY-2 Pro',year:2020,tech:'FDM',vol:[255,255,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:120,speedMax:150,src:'tronxy',flags:['year?']},
 {id:'tronxy-xy-2-pro-titan',brand:'Tronxy',model:'XY-2 Pro Titan',year:2021,tech:'FDM',vol:[255,255,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:110,speedMax:100,src:'tronxy',flags:['year?','spec?']},
 {id:'tronxy-xy-3-pro',brand:'Tronxy',model:'XY-3 Pro',year:2020,tech:'FDM',vol:[300,300,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:100,speedMax:150,src:'tronxy',flags:['year?','spec?']},
 {id:'tronxy-xy-3-pro-v2',brand:'Tronxy',model:'XY-3 Pro V2',year:2021,tech:'FDM',vol:[300,300,400],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:100,speedMax:150,src:'tronxy',flags:['year?']},
 {id:'tronxy-xy-3-se',brand:'Tronxy',model:'XY-3 SE',year:2021,tech:'FDM',vol:[255,255,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:275,bedMax:100,speedMax:150,src:'tronxy'},
  {id:'ultimaker-factor-4',brand:'Ultimaker',model:'Factor 4',year:2024,tech:'FDM',vol:[330,240,300],nozzle:null,nozzleOpt:null,nozzleMax:340,bedMax:120,speedMax:null,src:'ultimaker'},
  {id:'ultimaker-s7',brand:'Ultimaker',model:'S7',year:2022,tech:'FDM',vol:[330,240,300],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:280,bedMax:140,speedMax:null,src:'ultimaker'},
 {id:'ultimaker-s8',brand:'Ultimaker',model:'S8',year:2025,tech:'FDM',vol:[330,240,300],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:340,bedMax:120,speedMax:null,src:'ultimaker'},
  {id:'uniformation-gk3',brand:'Uniformation',model:'GK3',year:2024,tech:'Resin',sub:'MSLA',vol:[211,118,240],lcd:"9.6\" 16K",lcdRes:[15120,6230],layerMin:0.03,layerMax:0.1,speedMax:108,src:'uniformation'},
  {id:'uniformation-gk3-pro',brand:'Uniformation',model:'GK3 Pro',year:2024,tech:'Resin',sub:'MSLA',vol:[211,118,240],lcd:"9.6\" 16K",lcdRes:[15120,6230],layerMin:0.03,layerMax:0.1,speedMax:108,src:'uniformation'},
  {id:'uniformation-gk3-ultra',brand:'Uniformation',model:'GK3 Ultra',year:2024,tech:'Resin',sub:'MSLA',vol:[300,160,300],lcd:"13.5\" 16K",lcdRes:[15120,6230],layerMin:0.03,layerMax:0.1,speedMax:null,flags:['spec?'],src:'uniformation'},
  {id:'uniformation-gktwo',brand:'Uniformation',model:'GKtwo',year:2022,tech:'Resin',sub:'MSLA',vol:[228,128,245],lcd:"10.3\" 8K",lcdRes:[7680,4320],layerMin:0.03,layerMax:0.1,speedMax:35,src:'uniformation'},
  {id:'voron-0-1',brand:'Voron',model:'Voron 0.1',year:2021,tech:'FDM',vol:[120,120,120],nozzle:null,nozzleOpt:null,nozzleMax:null,bedMax:null,speedMax:null,src:'voron'},
  {id:'voron-0-2',brand:'Voron',model:'Voron 0.2',year:2023,tech:'FDM',vol:[120,120,120],nozzle:null,nozzleOpt:null,nozzleMax:null,bedMax:null,speedMax:null,src:'voron'},
  {id:'voron-2-4-r2',brand:'Voron',model:'Voron 2.4 R2',year:2022,tech:'FDM',vol:[250,250,250],nozzle:null,nozzleOpt:null,nozzleMax:null,bedMax:null,speedMax:null,sizes:[250,300,350],src:'voron'},
  {id:'voron-trident',brand:'Voron',model:'Voron Trident',year:2021,tech:'FDM',vol:[250,250,250],nozzle:null,nozzleOpt:null,nozzleMax:null,bedMax:null,speedMax:null,sizes:[250,300,350],src:'voron'}
];
var PRT_DB_SRC={
 creality:'Creality store & product pages (store.creality.com, creality.com)',
 prusa:'Prusa product pages (prusa3d.com)',
 bambulab:'Bambu Lab tech specs (bambulab.com)',
 anycubic:'Anycubic product pages (store.anycubic.com)',
 elegoo:'Elegoo wiki, product pages & manuals (elegoo.com)',
 phrozen:'Phrozen product pages & help centre (phrozen3d.com)',
 formlabs:'Formlabs (formlabs.com)',
 ultimaker:'UltiMaker (ultimaker.com)',
 flashforge:'FlashForge (flashforge.com, uk.flashforge.com)',
 qidi:'QIDI (qidi3d.com, uk.qidi3d.com)',
 voron:'Voron Design — build volumes only (via Wikipedia)',
 sovol:'Sovol manufacturer & retailer listings; OrcaSlicer compatibility data',
 ankermake:'AnkerMake (ankermake.com)',
 peopoly:'Peopoly launch coverage (3D Printing Industry)',
 uniformation:'Uniformation (uniformation3d.com)',
 heygears:'HeyGears (heygears.com, store.heygears.com)',
 eos:'EOS (eos.info)',
 hp:'HP (hp.com)',
 artillery:'Artillery (artillery3d.com)',
 flsun:'FLSUN (flsun3d.com)',
 longer:'Longer (longer3d.com, longer.net)',
 tronxy:'Tronxy (tronxy.com, store.tronxy.com)',
 mingda:'Mingda (3dmingdaofficial.com)',
 eryone:'Eryone (eryone3d.com)',
 geeetech:'Geeetech wiki (wiki.geeetech.com)',};
function prtLayerFor(mc){ if(mc.db&&mc.row&&mc.row.tech==='Resin'){ var L=0.05, lo=mc.row.layerMin, hi=mc.row.layerMax; if(lo!=null&&L<lo)L=lo; if(hi!=null&&L>hi)L=hi; return L; } return mc.process==='MSLA'?0.05 : mc.process==='DMLS'?0.03 : 0.2; }
/* ---------- installed set: lives in the profile record (brief §D1) ---------- */
function prtProfile(){ if(typeof S==='undefined') return {printers:[],printerOverrides:{},customPrinters:[],printerUnits:[],printerTune:{}};
  if(!S.profile) S.profile={name:'Paul Hesketh', email:'paulhesketh76@gmail.com'};
  if(!Array.isArray(S.profile.printers)) S.profile.printers=[];
  if(!Array.isArray(S.profile.printerUnits)) S.profile.printerUnits=[];
  if(!S.profile.printerOverrides||typeof S.profile.printerOverrides!=='object') S.profile.printerOverrides={};
  if(!S.profile.printerTune||typeof S.profile.printerTune!=='object') S.profile.printerTune={};
  if(!Array.isArray(S.profile.customPrinters)) S.profile.customPrinters=[];
  /* v5.18 migration: installed printers used to be a set of model ids
     (S.profile.printers). Each physical unit now has its own record in
     S.profile.printerUnits. A profile with printers but no units migrates
     once, here, lazily: one unit per installed model, iid 'u-'+modelId,
     name from prtDefaultUnitName (v5.19: "Brand Model #1" — the first unit
     of a model name; a second same-named model in the same migration
     becomes #2), and any model-keyed printerTune entry moves to
     that unit's iid so existing dial-in settings survive. Idempotent —
     re-running it on an un-saved profile rebuilds the same units — and
     it runs on every load path (local, cloud, cross-window) because they
     all come through here before any printer is shown. */
  if(!S.profile._unitsMigrated){
    S.profile._unitsMigrated=true;
    if(S.profile.printerUnits.length===0 && S.profile.printers.length){
      var seenM={};
      S.profile.printers.forEach(function(id){
        if(seenM[id]) return; seenM[id]=true;
        var row=prtRowRaw(id); if(!row) return;
        var unit={iid:'u-'+id, modelId:id, name:prtDefaultUnitName(row), autoName:true};
        S.profile.printerUnits.push(unit);
        if(S.profile.printerTune && S.profile.printerTune[id] && !S.profile.printerTune[unit.iid]){
          S.profile.printerTune[unit.iid]=S.profile.printerTune[id]; delete S.profile.printerTune[id]; }
      });
    }
  }
  return S.profile; }
/* ---------- per-printer units (v5.18) ---------- */
function prtUnitByIid(iid){ var p=prtProfile(); for(var i=0;i<p.printerUnits.length;i++) if(p.printerUnits[i].iid===iid) return p.printerUnits[i]; return null; }
function prtNextIid(modelId){ var p=prtProfile(), base='u-'+modelId, iid=base, n=2;
  function taken(x){ for(var i=0;i<p.printerUnits.length;i++) if(p.printerUnits[i].iid===x) return true; return false; }
  while(taken(iid)) iid=base+'-'+(n++);
  return iid; }
/* Default name (v5.19): brand + model + " #N" on EVERY unit — the first
   unit of a model is "Anycubic Kobra X #1", the second " #2", then " #3"
   (Paul: "first one added has #1 and each other added increases"). The
   number counts units sharing the model NAME, so the two Centauri Carbon 2
   variants (same model name, different rows) number against each other
   too. The name is only a default: Rename changes it and clears the
   auto-name flag, so a custom name is never renumbered.
   Legacy (v5.18) units carry the old scheme — "Brand Model", "Brand Model
   2" — and no flag. When a unit is added, prtRenumberAutoUnits renumbers
   the default-named units of that model name into the #N scheme in
   creation order (first-created → #1), matching either the flag or the
   old name forms; a custom-renamed unit is left exactly as it is. */
function prtIsDefaultName(name, base){ if(name===base) return true;
  var m=/(^.*) #(\d+)$/.exec(name); if(m&&m[1]===base) return true;
  var m2=/(^.*) (\d+)$/.exec(name); if(m2&&m2[1]===base) return true;
  return false; }
function prtRenumberAutoUnits(base){ var p=prtProfile(), n=0;
  p.printerUnits.forEach(function(u){
    /* Only units of this model NAME renumber — the flag alone is not
       enough: a Kobra X unit is auto-named but must never be renumbered
       into the Centauri Carbon 2 sequence (or vice versa). */
    var row=prtRowRaw(u.modelId), ubase=row? row.brand+' '+row.model : null;
    if(ubase===base && (u.autoName||prtIsDefaultName(u.name, base))){ n++; u.name=base+' #'+n; u.autoName=true; } });
  return n; }
function prtDefaultUnitName(row){ var p=prtProfile(), base=row.brand+' '+row.model;
  var n=prtRenumberAutoUnits(base), name=base+' #'+(n+1);
  function taken(x){ for(var i=0;i<p.printerUnits.length;i++) if(p.printerUnits[i].name===x) return true; return false; }
  while(taken(name)) name=base+' #'+(++n+1);
  return name; }
function prtAddUnit(modelId){ var p=prtProfile(); var row=prtRowRaw(modelId); if(!row) return null;
  var unit={iid:prtNextIid(modelId), modelId:modelId, name:prtDefaultUnitName(row), autoName:true};
  p.printerUnits.push(unit); prtSyncPrintersList(); return unit; }
/* S.profile.printers is the derived distinct-model list (legacy shape,
   still what the sync copy points carry): rebuild it from the units. */
function prtSyncPrintersList(){ var p=prtProfile(), seen={}; p.printers=[];
  p.printerUnits.forEach(function(u){ if(!seen[u.modelId]){ seen[u.modelId]=true; p.printers.push(u.modelId); } }); }
function prtDbRow(id){ for(var i=0;i<PRT_PRINTER_DB.length;i++) if(PRT_PRINTER_DB[i].id===id) return PRT_PRINTER_DB[i]; return null; }
function prtCustomRow(id){ var p=prtProfile(); for(var i=0;i<p.customPrinters.length;i++) if(p.customPrinters[i].id===id) return p.customPrinters[i]; return null; }
function prtRowRaw(id){ return prtDbRow(id)||prtCustomRow(id); }
function prtRow(id){ var raw=prtRowRaw(id); if(!raw) return null; var ov=prtProfile().printerOverrides[id]||{}; var r={}; for(var k in raw) r[k]=raw[k]; for(var k2 in ov) r[k2]=ov[k2]; return r; }
function prtIsInstalled(id){ var p=prtProfile(); for(var i=0;i<p.printerUnits.length;i++) if(p.printerUnits[i].modelId===id) return true; return false; }
function prtInstalledCount(id){ var n=0, p=prtProfile(); p.printerUnits.forEach(function(u){ if(u.modelId===id) n++; }); return n; }
/* Rename a unit (v5.18): the name is the unit's label everywhere it is
   listed. Names must stay unique across units so two Kobra X units can
   never again be told apart only by position. */
function prtRenameUnit(iid){ var p=prtProfile(); var unit=prtUnitByIid(iid); if(!unit) return;
  var el=document.getElementById('nm-'+iid); var name=el? String(el.value).trim() : '';
  if(!name){ toast('Give the printer a name — it cannot be blank.'); return; }
  var clash=null; p.printerUnits.forEach(function(u){ if(u.iid!==iid&&u.name===name) clash=u; });
  if(clash){ toast('Another printer is already called \u201c'+name+'\u201d — pick a different name.'); return; }
  var old=unit.name; unit.name=name; unit.autoName=false; /* v5.19: a renamed unit is custom — never auto-renumbered */
  prtSaveProfile();
  logEvent('TaskStatusChanged','Print: printer renamed — '+old+' is now '+name);
  toast('Renamed — '+old+' is now '+name+'.'); render(); }
function prtSaveProfile(){ var p=prtProfile(); prtSyncPrintersList();
  try{ var rec={}; try{ var raw=localStorage.getItem(PROFILE_KEY); if(raw) rec=JSON.parse(raw)||{}; }catch(e){}
    rec.email=p.email||'paulhesketh76@gmail.com';
    if(typeof QUICK_IDS!=='undefined') rec.tileOrder=QUICK_IDS.slice();
    if(typeof profileTileUpdated!=='undefined'&&profileTileUpdated) rec.tileOrderUpdated=profileTileUpdated;
    rec.printers=p.printers.slice(); rec.printerUnits=p.printerUnits; rec.printerOverrides=p.printerOverrides; rec.printerTune=p.printerTune||{}; rec.customPrinters=p.customPrinters;
    rec.activeMachine=PRT.machine; rec.printersUpdated=new Date().toISOString();
    localStorage.setItem(PROFILE_KEY, JSON.stringify(rec)); }catch(e){}
  if(typeof fbSaveCloudProfile==='function'){ try{ fbSaveCloudProfile(); }catch(e){} }
  if(typeof csEnqueueSuite==='function'&&typeof csCanSync==='function'){ try{ if(csCanSync()) csEnqueueSuite(); }catch(e){} } }
/* ---------- display helpers ---------- */
function prtNum(v){ return v==null? '∞' : String(Math.round(v*100)/100); }
function prtVolStr(vol){ if(!vol) return '—'; return vol.map(function(v){ return v==null? '∞ (belt)' : prtNum(v); }).join(' × ')+' mm'; }
function prtVolSize(vol){ return (vol[0]||0)*(vol[1]||0)*(vol[2]==null? 1000 : vol[2]); }
function prtVolFits(vol, dims){ if(!vol||!dims) return false; for(var i=0;i<3;i++){ if(vol[i]!=null && dims[i]>vol[i]) return false; } return true; }
function prtKeySpec(r){ if(!r) return '';
  if(r.tech==='Resin'){ var parts=[];
    parts.push(r.lcd? r.lcd+(r.lcdRes? ' · '+r.lcdRes[0]+'×'+r.lcdRes[1] : '') : (r.sub==='DLP'? 'DLP projector'+(r.lcdRes? ' · '+r.lcdRes[0]+'×'+r.lcdRes[1] : '') : r.sub==='SLA'? 'Laser SLA (no LCD)' : (r.note||'LCD not published')));
    if(r.layerMin==null&&r.layerMax==null) parts.push('layer range not published');
    else parts.push((r.layerMin==null?'from —':r.layerMin)+'–'+(r.layerMax==null?'—':r.layerMax)+' mm layers');
    parts.push(r.speedMax==null? 'max speed not published' : r.speedMax+' mm/h max');
    return parts.join(' · '); }
  if(r.tech==='Specialist'){ var sp2=[r.sub||'Specialist'];
    if(r.layerMin==null&&r.layerMax==null) sp2.push('layer range not published');
    else sp2.push((r.layerMin==null?'from —':r.layerMin)+'–'+(r.layerMax==null?'—':r.layerMax)+' mm layers');
    if(r.note) sp2.push(r.note);
    return sp2.join(' · '); }
  var p2=[];
  p2.push(r.nozzle? r.nozzle.join('/')+' mm nozzle'+(r.nozzleOpt? ' (opt '+r.nozzleOpt.join('/')+')':'')+(r.nozzles===2?' ×2':'') : 'nozzle not published');
  p2.push(r.nozzleMax==null? 'nozzle temp not published' : r.nozzleMax+' °C');
  p2.push(r.bedMax==null? 'bed temp not published' : 'bed '+r.bedMax+' °C');
  p2.push(r.speedMax==null? 'max speed not published' : r.speedMax+' mm/s max');
  if(r.volDual) p2.push('dual volume '+prtVolStr(r.volDual));
  if(r.sizes) p2.push('kit sizes '+r.sizes.join(' / ')+' mm');
  return p2.join(' · '); }
function prtFlagNotes(r){ var out=[]; if(r&&r.flags){ if(r.flags.indexOf('year?')>=0) out.push('Year unconfirmed'); if(r.flags.indexOf('spec?')>=0) out.push('Spec disputed between sources'); } return out; }
function prtTechChip(r){ if(r.tech==='Resin') return 'Resin · '+(r.sub||'MSLA'); if(r.tech==='Specialist') return 'Specialist · '+(r.sub||''); return 'FDM'; }
/* ---------- database/custom row -> machine profile (M2 process defaults) ---------- */
function prtToMachine(row, unit){ var r=prtRow(row.id)||row; var isResin=r.tech==='Resin', isSpec=r.tech==='Specialist';
  var proc=isResin?'MSLA':(isSpec?(r.sub||'SLS'):'FDM');
  /* Specialist rate/power defaults are the validated bureau-profile rates for
     the same process (PRT_MACHINES: SLS £9.50/2.60 kW, MJF £11.00/3.10 kW,
     DMLS £38.00/4.50 kW) — process defaults, labelled as such, never a
     measurement for this printer; set your own under "My figures / edit". */
  var rateDef=isResin?2.40:(isSpec?({SLS:9.50,MJF:11.00,DMLS:38.00}[proc]||9.50):1.10);
  var powDef=isResin?0.12:(isSpec?({SLS:2.60,MJF:3.10,DMLS:4.50}[proc]||2.60):0.28);
  return {id:unit? unit.iid : r.id, modelId:r.id, name:unit? unit.name : (r.brand+' '+r.model), modelName:r.brand+' '+r.model, process:proc, sub:isResin?(r.sub||'MSLA'):(isSpec?proc:null),
    vol:r.vol, rate:(r.rate!=null? r.rate : rateDef), power:(r.power!=null? r.power : powDef),
    mats:isResin?'resin':(isSpec?(proc==='DMLS'?'metal':'powder'):'fdm'), validated:null, db:true, custom:!!r.custom, row:r,
    note:prtKeySpec(r)+(r.custom?' · your custom profile':' · database profile — specs from '+r.brand)}; }
function prtInstalledMachines(){ var p=prtProfile(), out=[];
  p.printerUnits.forEach(function(u){ var row=prtRowRaw(u.modelId); if(row) out.push(prtToMachine(row,u)); }); return out; }
function prtEffectiveMachines(){ return prtInstalledMachines().concat(PRT_MACHINES); }
/* ---------- install / remove (I2, I3) ---------- */
function prtBureauRow(id){ for(var i=0;i<PRT_BUREAU.length;i++) if(PRT_BUREAU[i].id===id) return PRT_BUREAU[i]; return null; }
/* v5.18: installing the same model twice creates a second UNIT — there is
   no duplicate refusal any more. Each unit gets its own iid and its own
   default name (v5.19: "Anycubic Kobra X #1", then " #2"). */
function prtInstall(id){ var p=prtProfile();
  if(prtBureauRow(id)){ toast('That is a bureau profile — no printer to install. Use it as a slicing profile instead.'); return; }
  var row=prtRowRaw(id); if(!row) return;
  var unit=prtAddUnit(id); if(!unit) return;
  prtSaveProfile();
  logEvent('PrinterInstalled','Printer installed — '+unit.name+' added to My printers');
  toast('Installed — '+unit.name+' added to My printers'); render(); }
/* v5.18: id is a unit iid (My printers / Printers stage) or a model id
   (database browse row) — either way exactly ONE physical unit goes, and
   its dial-in settings go with it. Model-level overrides are shared by
   every unit of that model, so they are cleared only when the last unit
   of the model is removed. */
function prtRemove(id){ var p=prtProfile();
  var unit=prtUnitByIid(id);
  if(!unit){ var found=null; p.printerUnits.forEach(function(u){ if(!found&&u.modelId===id) found=u; }); unit=found; }
  if(!unit) return;
  var row=prtRowRaw(unit.modelId);
  p.printerUnits=p.printerUnits.filter(function(u){ return u.iid!==unit.iid; });
  prtSyncPrintersList();
  if(p.printerTune) delete p.printerTune[unit.iid];
  if(typeof PRT_MY_OPEN!=='undefined') delete PRT_MY_OPEN[unit.iid];
  if(typeof PRT_EDITING!=='undefined'&&PRT_EDITING===unit.iid) PRT_EDITING='';
  var anyLeft=false; p.printerUnits.forEach(function(u){ if(u.modelId===unit.modelId) anyLeft=true; });
  if(!anyLeft) delete p.printerOverrides[unit.modelId];
  var wasSlicing=PRT.machine===unit.iid; if(wasSlicing){ PRT.machine=''; PRT.layer=prtLayerFor(prtMachine()); }
  prtSaveProfile(); logEvent('PrinterRemoved','Printer removed from My printers — '+unit.name);
  toast(wasSlicing? 'Removed printer was the slicing profile — now using '+prtMachine().name+'.' : 'Removed '+unit.name+' from My printers'); render(); }
/* ---------- per-printer overrides: user-filled n/v fields + rate/power (I5, M2) ---------- */
var PRT_EDITING='';
function prtToggleEdit(id){ PRT_EDITING=(PRT_EDITING===id)? '' : id; render(); }
function prtOvVal(id, field){ var el=document.getElementById('ov-'+id+'-'+field); return el? el.value.trim() : ''; }
/* v5.18: id is a unit iid; overrides are per MODEL (published figures for
   the model, shared by every unit of it), so they are stored under the
   unit's modelId while the form fields are keyed by the iid. */
function prtSaveOverrides(id){ var p=prtProfile(); var unit=prtUnitByIid(id); var modelId=unit? unit.modelId : id;
  var ov={}; var raw=prtRowRaw(modelId); if(!raw) return;
  function numF(f){ var v=prtOvVal(id,f); if(v==='') return; var n=Number(v); if(!isNaN(n)) ov[f]=n; }
  function listF(f){ var v=prtOvVal(id,f); if(v==='') return; var a=v.split(',').map(function(s){ return Number(s.trim()); }).filter(function(n){ return !isNaN(n)&&n>0; }); if(a.length) ov[f]=a; }
  ['nozzleMax','bedMax','speedMax','layerMin','layerMax','rate','power'].forEach(numF); listF('nozzle');
  var vx=Number(prtOvVal(id,'volX')), vy=Number(prtOvVal(id,'volY')), vz=prtOvVal(id,'volZ');
  if(vx>0&&vy>0) ov.vol=[vx,vy,(vz===''||vz==='belt')? null : Number(vz)];
  if(Object.keys(ov).length) p.printerOverrides[modelId]=ov; else delete p.printerOverrides[modelId];
  prtSaveProfile(); logEvent('TaskStatusChanged','Print: per-printer details saved for '+(raw.brand+' '+raw.model)+' (profile overrides — the database row is unchanged)');
  toast('Saved — your figures for '+raw.brand+' '+raw.model+' now apply on this profile.'); render(); }
function prtOvField(id, label, field, val, hint){ return '<div class="field"><label>'+label+'</label><input id="ov-'+id+'-'+field+'" type="text" inputmode="decimal" value="'+(val==null?'':esc(String(val)))+'" placeholder="Not published">'+(hint?'<p class="tiny mut">'+hint+'</p>':'')+'</div>'; }
function prtEditForm(mc){ var r=mc.row, raw=prtRowRaw(mc.modelId||mc.id);
  function eff(f){ return r[f]; }
  var h='<div style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><p class="small mut">Fields the manufacturer does not publish are yours to fill — values are stored on your profile as overrides and never edit the database row. Leave a field blank to clear it back to the published figure.</p><div class="row">'
   + prtOvField(mc.id,'Build volume X (mm)','volX', r.vol? r.vol[0] : '')
   + prtOvField(mc.id,'Build volume Y (mm)','volY', r.vol? r.vol[1] : '')
   + prtOvField(mc.id,'Build volume Z (mm) — blank or "belt" = no limit','volZ', r.vol? (r.vol[2]==null?'belt':r.vol[2]) : '')+'</div><div class="row">';
  if(r.tech==='Resin'){ h+= prtOvField(mc.id,'Layer min (mm)','layerMin', eff('layerMin')) + prtOvField(mc.id,'Layer max (mm)','layerMax', eff('layerMax')) + prtOvField(mc.id,'Max speed (mm/h)','speedMax', eff('speedMax')); }
  else if(r.tech==='Specialist'){ h+= prtOvField(mc.id,'Layer min (mm)','layerMin', eff('layerMin')) + prtOvField(mc.id,'Layer max (mm)','layerMax', eff('layerMax')) + prtOvField(mc.id,'Max build speed — as published by the manufacturer','speedMax', eff('speedMax')); }
  else { h+= prtOvField(mc.id,'Nozzle sizes (mm, comma list)','nozzle', r.nozzle? r.nozzle.join(', ') : '') + prtOvField(mc.id,'Max nozzle temp (°C)','nozzleMax', eff('nozzleMax')) + prtOvField(mc.id,'Max bed temp (°C)','bedMax', eff('bedMax')) + prtOvField(mc.id,'Max speed (mm/s)','speedMax', eff('speedMax')); }
  h+='</div><div class="row">'
   + prtOvField(mc.id,'Machine rate (£/h)','rate', r.rate, 'Process default £'+fmt(mc.process==='MSLA'?2.40:({SLS:9.50,MJF:11.00,DMLS:38.00}[mc.process]||1.10),2)+'/h until you set your own')
   + prtOvField(mc.id,'Power draw (kW)','power', r.power, 'Process default '+(mc.process==='MSLA'?'0.12':({SLS:2.60,MJF:3.10,DMLS:4.50}[mc.process]||'0.28'))+' kW until you set your own')
   +'</div><div class="row"><button class="primary small" onclick="prtSaveOverrides(\''+mc.id+'\')">Save my figures</button><button class="small" onclick="prtToggleEdit(\''+mc.id+'\')">Close</button></div>'
   +(raw&&raw.custom?'':'<p class="tiny mut" style="margin-top:6px">Published figures for reference: '+esc(prtKeySpec(raw||r))+'</p>')+'</div>';
  return h; }
/* ---------- custom printers (I4) ---------- */
var PRT_CUST={open:false, editId:null, brand:'', model:'', tech:'FDM', x:'', y:'', z:'', nozzle:'', nozzleMax:'', bedMax:'', speedMax:'', lcd:'', layerMin:'', layerMax:''};
function prtSlug(s){ return String(s||'').toLowerCase().replace(/\+/g,'-plus').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,''); }
function prtCustomNew(){ PRT_CUST={open:true, editId:null, brand:'', model:'', tech:'FDM', x:'', y:'', z:'', nozzle:'', nozzleMax:'', bedMax:'', speedMax:'', lcd:'', layerMin:'', layerMax:''}; render(); }
function prtCustomEdit(id){ var r=prtCustomRow(id); if(!r) return;
  PRT_CUST={open:true, editId:id, brand:r.brand, model:r.model, tech:r.tech, x:r.vol[0], y:r.vol[1], z:(r.vol[2]==null?'':r.vol[2]),
    nozzle:r.nozzle? r.nozzle.join(', ') : '', nozzleMax:r.nozzleMax==null?'':r.nozzleMax, bedMax:r.bedMax==null?'':r.bedMax, speedMax:r.speedMax==null?'':r.speedMax,
    lcd:r.lcd||'', layerMin:r.layerMin==null?'':r.layerMin, layerMax:r.layerMax==null?'':r.layerMax}; render(); }
function prtCustomSave(){ var C=PRT_CUST, p=prtProfile();
  var brand=C.brand.trim(), model=C.model.trim(), x=Number(C.x), y=Number(C.y), z=(C.z===''||C.z==null)? null : Number(C.z);
  if(!brand||!model){ toast('Give the printer a brand and a model name.'); return; }
  if(!(x>0)||!(y>0)||(z!=null&&!(z>0))){ toast('Build volume X and Y are required and must be above 0 (Z may be blank for a belt printer).'); return; }
  function numOrNull(v){ var n=Number(v); return (v===''||v==null||isNaN(n))? null : n; }
  var row;
  if(C.tech==='Resin'){ row={brand:brand, model:model, tech:'Resin', sub:'MSLA', vol:[x,y,z], lcd:C.lcd.trim()||null, lcdRes:null, layerMin:numOrNull(C.layerMin), layerMax:numOrNull(C.layerMax), speedMax:numOrNull(C.speedMax), custom:true, src:'custom'}; }
  else { var nz=C.nozzle.split(',').map(function(s){ return Number(s.trim()); }).filter(function(n){ return !isNaN(n)&&n>0; });
    row={brand:brand, model:model, tech:'FDM', vol:[x,y,z], nozzle:nz.length? nz : null, nozzleOpt:null, nozzleMax:numOrNull(C.nozzleMax), bedMax:numOrNull(C.bedMax), speedMax:numOrNull(C.speedMax), custom:true, src:'custom'}; }
  if(C.editId){ row.id=C.editId; row.year=(prtCustomRow(C.editId)||{}).year||null;
    p.customPrinters=p.customPrinters.map(function(r){ return r.id===C.editId? row : r; }); }
  else { row.id='custom-'+(prtSlug(brand+'-'+model)||'printer'); var base=row.id, n=2; while(prtRowRaw(row.id)) row.id=base+'-'+(n++);
    row.year=null; p.customPrinters.push(row); }
  if(!C.editId) prtAddUnit(row.id); /* a custom printer is one physical unit; its unit is created here, not via the printers list */
  prtSaveProfile(); logEvent('PrinterInstalled','Custom printer '+(C.editId?'updated':'added')+' — '+brand+' '+model+' (stored on your profile, not in the database)');
  PRT_CUST.open=false; PRT_CUST.editId=null;
  toast((C.editId?'Updated':'Added')+' — '+brand+' '+model+' is in My printers.'); render(); }
function prtCustomDelete(id){ var p=prtProfile(); var r=prtCustomRow(id); if(!r) return;
  p.customPrinters=p.customPrinters.filter(function(x){ return x.id!==id; });
  /* deleting the custom printer removes its unit(s) too — tune included */
  var doomed=[]; p.printerUnits.forEach(function(u){ if(u.modelId===id) doomed.push(u.iid); });
  p.printerUnits=p.printerUnits.filter(function(u){ return u.modelId!==id; });
  prtSyncPrintersList(); delete p.printerOverrides[id];
  doomed.forEach(function(iid){ if(p.printerTune) delete p.printerTune[iid]; if(typeof PRT_MY_OPEN!=='undefined') delete PRT_MY_OPEN[iid]; if(typeof PRT_EDITING!=='undefined'&&PRT_EDITING===iid) PRT_EDITING=''; });
  if(doomed.indexOf(PRT.machine)>=0){ PRT.machine=''; PRT.layer=prtLayerFor(prtMachine()); }
  prtSaveProfile(); logEvent('PrinterRemoved','Custom printer deleted — '+r.brand+' '+r.model);
  toast('Deleted custom printer '+r.brand+' '+r.model+'.'); render(); }
/* ---------- database browser (D3) ----------
   Browse list order is fixed: PRT_PRINTER_DB order, which is brand then
   model (verified: 255/255 rows in order, case-insensitive). There is no
   sort control (Paul, 6 Dec 2026: "I don't need a 'sort' menu"). */
var PRT_BROWSE={q:'', tech:'All', minX:'', minY:'', minZ:'', fits:false};
function prtBrowseList(){ var B=PRT_BROWSE, q=B.q.trim().toLowerCase();
  var rows=PRT_PRINTER_DB.filter(function(r){
    if(B.tech!=='All'&&r.tech!==B.tech) return false;
    if(q&&(r.brand+' '+r.model).toLowerCase().indexOf(q)<0) return false;
    var mins=[B.minX,B.minY,B.minZ];
    for(var i=0;i<3;i++){ var mv=parseFloat(mins[i]); if(!isNaN(mv)){ var av=r.vol[i]; if(av!=null&&av<mv) return false; } }
    if(B.fits){ if(!modelLoaded()) return false; if(!prtVolFits(r.vol, S.model.dims)) return false; }
    return true; });
  return rows; }
function prtDbRowHTML(r){ var inst=prtIsInstalled(r.id), n=prtInstalledCount(r.id), flags=prtFlagNotes(r);
  return '<div class="card menucard" style="margin-bottom:8px;padding:12px 14px"><div class="spread"><div><b>'+esc(r.brand)+' '+esc(r.model)+'</b> <span class="chip">'+r.year+'</span> <span class="chip tech">'+prtTechChip(r)+'</span>'
   +(flags.length? ' <span class="chip" style="border-color:var(--warn,#ffb03a);color:var(--warn,#ffb03a)">'+flags.join(' · ')+'</span>' : '')
   +'</div>'+(inst? '<span class="row" style="gap:6px"><span class="small ok">Installed ✓'+(n>1?' ×'+n:'')+'</span><button class="small primary" onclick="prtInstall(\''+r.id+'\')">Add Another</button><button class="small" onclick="prtRemove(\''+r.id+'\')">'+(n>1?'Remove one':'Remove')+'</button></span>' : '<button class="small primary" onclick="prtInstall(\''+r.id+'\')">Add</button>')+'</div>'
   +'<dl class="kv" style="margin-top:6px"><dt>Build volume</dt><dd>'+prtVolStr(r.vol)+'</dd><dt>Key specs</dt><dd style="font-family:var(--sans)">'+esc(prtKeySpec(r))+'</dd><dt>Source</dt><dd style="font-family:var(--sans)">'+esc(PRT_DB_SRC[r.src]||r.brand)+'</dd></dl></div>'; }
function prtDbListHTML(){ var rows=prtBrowseList();
  return '<p class="small mut" style="margin-bottom:8px">'+rows.length+' of '+PRT_PRINTER_DB.length+' printers shown — FDM and resin, 2021–2026, plus specialist commercial machines. Figures a manufacturer does not publish are shown as “not published”, never guessed.</p>'
   +(rows.length? rows.map(prtDbRowHTML).join('') : '<p class="small mut">No printers match — clear the search or filters, or add yours below as a custom printer.</p>'); }
function prtBrowseRefresh(){ var el=document.getElementById('prtDbList'); if(el) el.innerHTML=prtDbListHTML(); }
/* ---------- jump-menu picker: Technology -> Manufacturer -> Model -> Variant (Paul, 6 Dec 2026) ----------
   Every list is derived from PRT_PRINTER_DB plus PRT_BUREAU — nothing is invented.
   Technology: FDM (177) / Resin (71) from the DB, plus Specialist (7 live
   commercial machines from the DB + 3 bureau profiles). Specialist covers
   commercial/industrial printing — SLS, MJF and DMLS/metal.
   Manufacturer: brands with printers of the chosen technology. For Specialist
   the bureau profiles sit under manufacturer "PF3D bureau".
   Model: the DB's model names for that brand + technology.
   Variant: DB rows sharing one brand + model. The database carries NO variant
   field. One (brand, model) occurs twice — Elegoo Centauri Carbon 2 (base
   machine + ELEGOO × emoji® Centauri Carbon 2 Combo, CANVAS 4-colour module)
   — so the Variant step appears for that model (options labelled by row id,
   the only distinguishing value the DB carries); every other model has
   exactly one row and its flow ends at Model. If two rows ever share another
   brand+model, the Variant step appears for that model automatically.
   Mapping of the six validated profiles (PRT_MACHINES): the in-house FDM
   (CoreXY 220, Enclosed FDM 300) and MSLA (MSLA Resin 218 × 123) profiles are
   consumer-tech machines and already live under FDM / Resin — they are NOT
   duplicated into Specialist. Specialist's bureau entries are exactly the
   three commercial/industrial ones: SLS PA12, MJF PA12 and DMLS Metal.
   Bureau entries are slicing profiles only: no printer to install, no printer
   to send to. The picker says so and offers "Use as slicing profile" instead
   of Install — prtInstall refuses bureau ids outright. */
/* Bureau profiles as jump-menu rows, derived from PRT_MACHINES (single source
   of truth — volumes, validated dates and notes are not copied here). */
function prtBureauRowOf(mc){ return {id:mc.id, brand:'PF3D bureau', model:mc.name.replace(' — bureau profile',''), tech:'Specialist', sub:mc.process, vol:mc.vol, layerMin:null, layerMax:null, speedMax:null, note:mc.note, validated:mc.validated, bureau:true, src:'bureau'}; }
var PRT_BUREAU=PRT_MACHINES.filter(function(m){ return m.process==='SLS'||m.process==='MJF'||m.process==='DMLS'; }).map(prtBureauRowOf);
function prtJumpRows(){ return PRT_PRINTER_DB.concat(PRT_BUREAU); }
function prtJumpRow(id){ var rows=prtJumpRows(); for(var i=0;i<rows.length;i++) if(rows[i].id===id) return rows[i]; return null; }
var PRT_JUMP={tech:'',brand:'',model:'',variant:''};
function prtJumpTechnologies(){ var out=[]; prtJumpRows().forEach(function(r){ if(out.indexOf(r.tech)<0) out.push(r.tech); }); return out.sort(); }
function prtJumpManufacturers(tech){ var out=[]; prtJumpRows().forEach(function(r){ if(r.tech===tech&&out.indexOf(r.brand)<0) out.push(r.brand); }); return out.sort(); }
function prtJumpModels(tech,brand){ var out=[]; prtJumpRows().forEach(function(r){ if(r.tech===tech&&r.brand===brand&&out.indexOf(r.model)<0) out.push(r.model); }); return out.sort(); }
function prtJumpVariants(tech,brand,model){ return prtJumpRows().filter(function(r){ return r.tech===tech&&r.brand===brand&&r.model===model; }); }
function prtJumpSet(key,val){ var J=PRT_JUMP;
  if(key==='tech'){ J.tech=val; J.brand=''; J.model=''; J.variant=''; }
  else if(key==='brand'){ J.brand=val; J.model=''; J.variant=''; }
  else if(key==='model'){ J.model=val; J.variant=''; }
  else if(key==='variant'){ J.variant=val; }
  render(); }
function prtJumpSelHTML(label, n, key, placeholder, opts, disabled){
  var h='<div class="field"><label>'+n+' &middot; '+label+'</label><select'+(disabled?' disabled':'')+' onchange="prtJumpSet(\''+key+'\',this.value)"><option value="">'+placeholder+'</option>';
  h+=opts.map(function(o){ return '<option value="'+esc(o.v)+'"'+(o.sel?' selected':'')+'>'+esc(o.l)+'</option>'; }).join('');
  return h+'</select></div>'; }
function prtBureauRowHTML(r){ var mc=null; PRT_MACHINES.forEach(function(m){ if(m.id===r.id) mc=m; });
  return '<div class="card menucard" style="margin-bottom:8px;padding:12px 14px"><div class="spread"><div><b>PF3D bureau &mdash; '+esc(r.model)+'</b> <span class="chip tech">Specialist · '+esc(r.sub)+'</span> <span class="chip">Bureau profile</span></div></div>'
   +'<dl class="kv" style="margin-top:6px"><dt>Build volume</dt><dd>'+prtVolStr(r.vol)+'</dd><dt>Profile</dt><dd style="font-family:var(--sans)">'+esc(mc? mc.validated : '')+' — '+esc(mc? mc.note : '')+'</dd></dl>'
   +'<p class="small mut" style="margin-top:8px"><b>Bureau profile — no printer to send to; slicing profile only.</b> There is no machine to install and no printer a job can be sent to. Use it as the slicing profile for the estimate, or route the job to a bureau in PF3DManufacture.</p>'
   +'<div class="row" style="margin-top:8px"><button class="small primary" onclick="prtSetMachine(\''+r.id+'\')">Use as slicing profile</button></div></div>'; }
function prtJumpHTML(){ var J=PRT_JUMP;
  var techs=prtJumpTechnologies();
  var brands=J.tech? prtJumpManufacturers(J.tech) : [];
  var models=(J.tech&&J.brand)? prtJumpModels(J.tech,J.brand) : [];
  var variants=(J.tech&&J.brand&&J.model)? prtJumpVariants(J.tech,J.brand,J.model) : [];
  var showVariant=variants.length>1;
  var row=null;
  if(J.model){ if(showVariant){ if(J.variant) row=prtJumpRow(J.variant); } else if(variants.length===1) row=variants[0]; }
  var specN=PRT_PRINTER_DB.filter(function(r){ return r.tech==='Specialist'; }).length;
  var h='<div class="card menucard" style="margin-top:12px"><h3>Find a printer &mdash; jump menus</h3><p class="small mut">Pick the technology first, then the manufacturer, then the model. If a model comes in different variants, a fourth menu appears &mdash; otherwise picking the model is the last step. Specialist covers commercial/industrial printing (SLS, MJF, DMLS metal) — including bureau profiles, which have no printer to send to and are slicing profiles only.</p><div class="row">'
   +prtJumpSelHTML('Technology','1','tech','Choose technology...', techs.map(function(t){ return {v:t,l:t,sel:J.tech===t}; }), false)
   +prtJumpSelHTML('Manufacturer','2','brand','Choose manufacturer...', brands.map(function(b){ return {v:b,l:b,sel:J.brand===b}; }), !J.tech)
   +prtJumpSelHTML('Model','3','model','Choose model...', models.map(function(m){ return {v:m,l:m,sel:J.model===m}; }), !J.brand);
  if(showVariant){ h+=prtJumpSelHTML('Variant','4','variant','Choose variant...', variants.map(function(r){ return {v:r.id,l:r.brand+' '+r.model+' ('+r.id+')',sel:J.variant===r.id}; }), false); }
  h+='</div>';
  if(row) h+='<div style="margin-top:10px">'+(row.bureau? prtBureauRowHTML(row) : prtDbRowHTML(row))+'</div>';
  else if(J.model&&showVariant) h+='<p class="small mut" style="margin-top:10px">Choose a variant to see the printer.</p>';
  else if(J.tech||J.brand||J.model) h+='<p class="small mut" style="margin-top:10px">Keep picking &mdash; the printer appears here when the last menu is chosen.</p>';
  else h+='<p class="small mut" style="margin-top:10px">'+PRT_PRINTER_DB.length+' printers in the database &mdash; FDM and resin, 2021&ndash;2026, plus '+specN+' specialist commercial machines &mdash; and '+PRT_BUREAU.length+' bureau profiles.</p>';
  h+='<div class="row" style="margin-top:8px"><button class="small" onclick="PRT_JUMP={tech:\'\',brand:\'\',model:\'\',variant:\'\'};render()">Start again</button></div></div>';
  return h; }
/* ---------- send-to-printer jump menus (same cascade, over installed printers) ---------- */
var PRT_SEND_JUMP={tech:'',brand:'',model:'',variant:''};
function prtSendTech(mc){ if(mc.row&&mc.row.tech) return mc.row.tech; return mc.process==='MSLA'? 'Resin' : (mc.process==='FDM'? 'FDM' : mc.process); }
function prtSendJumpSet(key,val){ var J=PRT_SEND_JUMP;
  if(key==='tech'){ J.tech=val; J.brand=''; J.model=''; J.variant=''; }
  else if(key==='brand'){ J.brand=val; J.model=''; J.variant=''; }
  else if(key==='model'){ J.model=val; J.variant=''; }
  else if(key==='variant'){ J.variant=val; }
  prtSendOpen(true); }
function prtSendJumpHTML(mine){ var J=PRT_SEND_JUMP;
  function uniq(fn){ var out=[]; mine.forEach(function(mc){ var v=fn(mc); if(v&&out.indexOf(v)<0) out.push(v); }); return out.sort(); }
  var techs=uniq(function(mc){ return prtSendTech(mc); });
  if(techs.indexOf(J.tech)<0){ J.tech=''; J.brand=''; J.model=''; J.variant=''; }
  var brands=J.tech? uniq(function(mc){ return prtSendTech(mc)===J.tech? mc.row.brand : null; }) : [];
  if(brands.indexOf(J.brand)<0){ J.brand=''; J.model=''; J.variant=''; }
  var models=(J.tech&&J.brand)? uniq(function(mc){ return (prtSendTech(mc)===J.tech&&mc.row.brand===J.brand)? mc.row.model : null; }) : [];
  if(models.indexOf(J.model)<0){ J.model=''; J.variant=''; }
  var variants=(J.tech&&J.brand&&J.model)? mine.filter(function(mc){ return prtSendTech(mc)===J.tech&&mc.row.brand===J.brand&&mc.row.model===J.model; }) : [];
  var showVariant=variants.length>1;
  if(showVariant&&variants.map(function(mc){ return mc.id; }).indexOf(J.variant)<0) J.variant='';
  var h='<div class="card" style="margin-bottom:10px"><p class="small mut" style="margin-bottom:8px">Find an installed printer &mdash; technology first, then manufacturer, then model (and variant, only if the model has more than one installed).</p><div class="row">'
   +prtJumpSelHTML('Technology','1','tech','All technologies', techs.map(function(t){ return {v:t,l:t,sel:J.tech===t}; }), false)
   +prtJumpSelHTML('Manufacturer','2','brand','All manufacturers', brands.map(function(b){ return {v:b,l:b,sel:J.brand===b}; }), !J.tech)
   +prtJumpSelHTML('Model','3','model','All models', models.map(function(m){ return {v:m,l:m,sel:J.model===m}; }), !J.brand);
  /* prtJumpSelHTML wires prtJumpSet; the send picker needs prtSendJumpSet instead,
     so re-point the handler on every select built here. */
  h=h.split("prtJumpSet(").join("prtSendJumpSet(");
  if(showVariant){ h+=prtJumpSelHTML('Variant','4','variant','Choose variant...', variants.map(function(mc){ return {v:mc.id,l:mc.name,sel:J.variant===mc.id}; }), false).split("prtJumpSet(").join("prtSendJumpSet("); }
  h+='</div></div>';
  return h; }
function prtSendVisible(mine){ var J=PRT_SEND_JUMP;
  return mine.filter(function(mc){ if(J.tech&&prtSendTech(mc)!==J.tech) return false; if(J.brand&&mc.row.brand!==J.brand) return false; if(J.model&&mc.row.model!==J.model) return false; if(J.variant&&mc.id!==J.variant) return false; return true; }); }
/* ---------- My printers + browser: the Printers rail step (I1) ---------- */
function prtMyPrinterCard(mc){ var r=mc.row, isSlicing=prtMachine().id===mc.id;
  return '<div class="card menucard" style="margin-bottom:10px"><div class="spread"><div><b>'+esc(mc.name)+'</b>'+(mc.name!==mc.modelName?' <span class="small mut">'+esc(mc.modelName)+'</span>':'')+' <span class="chip tech">'+(mc.custom?'Custom':prtTechChip(r))+'</span>'+(isSlicing?' <span class="chip" style="border-color:var(--pap);color:var(--pap2)">Slicing profile</span>':'')+'</div>'
   +'<span class="row" style="gap:6px">'+(isSlicing?'':'<button class="small primary" onclick="prtSetMachine(\''+mc.id+'\')">Use this printer</button>')+'<button class="small" onclick="prtToggleEdit(\''+mc.id+'\')">'+(PRT_EDITING===mc.id?'Close details':'My figures / edit')+'</button>'+(mc.custom? '<button class="small" onclick="prtCustomEdit(\''+mc.modelId+'\')">Edit printer</button><button class="small" onclick="prtCustomDelete(\''+mc.modelId+'\')">Delete</button>' : '<button class="small" onclick="prtRemove(\''+mc.id+'\')">Remove</button>')+'</span></div>'
   +'<div class="row" style="margin-top:8px"><div class="field" style="flex:1;margin-bottom:0"><label>Printer name — shown in My printers and in the Print popup</label><input id="nm-'+mc.id+'" type="text" value="'+esc(mc.name)+'"></div><button class="small" style="align-self:flex-end" onclick="prtRenameUnit(\''+mc.id+'\')">Rename</button><button class="small primary" style="align-self:flex-end" onclick="prtInstall(\''+mc.modelId+'\')">Add Another</button></div>'
   +'<dl class="kv" style="margin-top:6px"><dt>Build volume</dt><dd>'+prtVolStr(mc.vol)+'</dd><dt>Key specs</dt><dd style="font-family:var(--sans)">'+esc(prtKeySpec(r))+'</dd>'
   +'<dt>Rate / power</dt><dd>£'+fmt(mc.rate,2)+' / h · '+mc.power+' kW — process default rate, not a measurement for this printer; set your own under “My figures / edit”</dd>'
   +'<dt>Profile</dt><dd style="font-family:var(--sans)">'+(mc.custom?'Your custom profile — stored on your profile only':'Database profile — specs from '+esc(r.brand)+' ('+esc(PRT_DB_SRC[r.src]||'')+')')+'</dd></dl>'
   +(PRT_EDITING===mc.id? prtEditForm(mc) : '')+'</div>'; }
function prtCustomFormHTML(){ var C=PRT_CUST; if(!C.open) return '<div class="card menucard" style="margin-top:12px"><h3>Add a printer not listed</h3><p class="small mut">Own a printer the database does not carry — an older model, a kit build, a machine we missed? Add it here. It is stored on your profile only and is never written into the database.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="prtCustomNew()">Add a custom printer</button></div></div>';
  function f(label, key, ph){ return '<div class="field"><label>'+label+'</label><input value="'+esc(String(C[key]))+'" placeholder="'+(ph||'')+'" onchange="PRT_CUST.'+key+'=this.value"></div>'; }
  var h='<div class="card menucard" style="margin-top:12px"><h3>'+(C.editId?'Edit custom printer':'Add a printer not listed')+'</h3><div class="row">'+f('Brand','brand','e.g. Creality')+f('Model','model','e.g. Ender-3 V2')+'</div>'
   +'<div class="field"><label>Technology</label><select onchange="PRT_CUST.tech=this.value;render()"><option'+(C.tech==='FDM'?' selected':'')+'>FDM</option><option'+(C.tech==='Resin'?' selected':'')+'>Resin</option></select></div>'
   +'<div class="row">'+f('Build volume X (mm) — required','x','220')+f('Build volume Y (mm) — required','y','220')+f('Build volume Z (mm) — blank = belt','z','250')+'</div>';
  if(C.tech==='Resin'){ h+='<div class="row">'+f('LCD (e.g. 10.1" 12K)','lcd')+f('Layer min (mm)','layerMin','0.01')+f('Layer max (mm)','layerMax','0.15')+f('Max speed (mm/h)','speedMax','105')+'</div>'; }
  else { h+='<div class="row">'+f('Nozzle sizes (mm, comma list)','nozzle','0.4')+f('Max nozzle temp (°C)','nozzleMax','300')+f('Max bed temp (°C)','bedMax','110')+f('Max speed (mm/s)','speedMax','500')+'</div>'; }
  h+='<div class="row" style="margin-top:8px"><button class="primary" onclick="prtCustomSave()">'+(C.editId?'Save changes':'Add to My printers')+'</button><button onclick="PRT_CUST.open=false;render()">Cancel</button></div><p class="small mut" style="margin-top:8px">Only brand, model and build volume are required — everything else can stay blank and shows as “not published”, exactly like a database row.</p></div>';
  return h; }
function prtPrintersStep(){ var mine=prtInstalledMachines(), B=PRT_BROWSE, hasM=modelLoaded();
  var center='<h2 style="font-size:17px;margin-bottom:6px">Printers</h2><p class="small" style="color:var(--ink2);max-width:780px">Your printers, installed from the PF3D printer database — real FDM, resin and specialist commercial machines (FDM and resin from 2021–2026; specialist machines as listed). Installing a printer here makes it available in Print, Split and Manufacture in the same moment; Use the jump menus below to find a printer in the database, or browse the full list.</p>'
   +'<h3 style="font-size:14px;margin:14px 0 8px">My printers</h3>'
   +(mine.length? mine.map(prtMyPrinterCard).join('') : '<div class="card menucard"><p class="small">No printers installed yet — browse the database below.</p></div>')
   + prtJumpHTML()
   +'<div class="card menucard" style="margin-top:12px"><h3>Browse database — '+PRT_PRINTER_DB.length+' printers</h3>'
   +'<div class="field"><label>Search by brand or model</label><input type="search" placeholder="e.g. k1, photon, saturn…" value="'+esc(B.q)+'" oninput="PRT_BROWSE.q=this.value;prtBrowseRefresh()"></div>'
   +'<div class="row"><div class="field"><label>Technology</label><select onchange="PRT_BROWSE.tech=this.value;prtBrowseRefresh()"><option'+(B.tech==='All'?' selected':'')+'>All</option><option'+(B.tech==='FDM'?' selected':'')+'>FDM</option><option'+(B.tech==='Resin'?' selected':'')+'>Resin</option><option'+(B.tech==='Specialist'?' selected':'')+'>Specialist</option></select></div></div>'
   +'<div class="row"><div class="field"><label>Min build X (mm)</label><input type="number" min="0" value="'+esc(B.minX)+'" onchange="PRT_BROWSE.minX=this.value;prtBrowseRefresh()"></div><div class="field"><label>Min build Y (mm)</label><input type="number" min="0" value="'+esc(B.minY)+'" onchange="PRT_BROWSE.minY=this.value;prtBrowseRefresh()"></div><div class="field"><label>Min build Z (mm)</label><input type="number" min="0" value="'+esc(B.minZ)+'" onchange="PRT_BROWSE.minZ=this.value;prtBrowseRefresh()"></div></div>'
   +'<div class="row" style="margin:4px 0 10px"><button class="small'+(B.fits?' primary':'')+'" '+(hasM?'':'disabled')+' onclick="PRT_BROWSE.fits=!PRT_BROWSE.fits;render()">Fits my model '+(B.fits?'— on':'— off')+'</button>'+(hasM? '<span class="small mut">Model: '+esc(S.model.name)+' · '+S.model.dims.map(function(d){ return fmt(d,1); }).join(' × ')+' mm</span>' : '<span class="small mut">Load a model to use the “fits my model” filter.</span>')+'</div>'
   +'<div id="prtDbList">'+prtDbListHTML()+'</div></div>'
   + prtCustomFormHTML();
  var insp=inspSection('How this works','<p class="small mut">Install adds the printer to your profile (this device, and your cloud profile while signed in) — it appears in the machine picker here, in Split\u2019s printer picker and in the printer farm at once. Remove takes it off your profile; print history keeps the printer\u2019s name as it was. Rate and power on a database profile are process defaults from the validated in-house profiles, labelled as such — set your own per printer under “My figures / edit”.</p>')
   +inspSection('Database sources','<p class="small mut">Every row is a real printer with its figures taken from the manufacturer sources listed on the row. Years or figures sources disagree on are flagged on the row, not hidden. Printers released before 2021 are out of scope for the database — add one you own as a custom printer.</p>');
  return {center:center, insp:insp}; }
/* ---------- send-to-printer picker (brief §C) ---------- */
var PRT_SEND={sel:{}};
function prtFitLine(vol){ if(!modelLoaded()) return '<span class="small mut">Load a model to check fit</span>';
  return prtVolFits(vol, S.model.dims)? '<span class="small ok">Fits — '+S.model.dims.map(function(d){ return fmt(d,1); }).join(' × ')+' mm model</span>' : '<span class="small warn">Over — the model is bigger than this printer</span>'; }
function prtSendSplit(id){ closeModal(); if(typeof SPL!=='undefined') SPL.printer=id; openApp('split'); toast('Split opened with that printer selected — size the pieces to fit it.'); }
function prtSendCard(mc, legacy){ var over=modelLoaded()&&!prtVolFits(mc.vol, S.model.dims);
  return '<div class="card" style="margin-bottom:10px"><div class="spread"><div><b>'+esc(mc.name)+'</b> <span class="chip">'+(legacy? mc.process : prtTechChip(mc.row))+'</span></div>'
   +'<label class="small" style="display:flex;align-items:center;gap:7px;min-height:44px"><input type="checkbox" style="width:20px;height:20px" '+(PRT_SEND.sel[mc.id]?'checked':'')+' onchange="PRT_SEND.sel[\''+mc.id+'\']=this.checked"> Queue job</label></div>'
   +'<dl class="kv" style="margin-top:5px"><dt>Build volume</dt><dd>'+prtVolStr(mc.vol)+'</dd><dt>Fit</dt><dd style="font-family:var(--sans)">'+prtFitLine(mc.vol)+(over? ' <button class="small" style="margin-left:6px" onclick="prtSendSplit(\''+mc.id+'\')">Over — split it</button>' : '')+'</dd></dl>'
   +'<div class="row" style="margin-top:8px"><button class="primary small" style="min-height:44px" onclick="prtSendHere(\''+mc.id+'\')">Send here</button></div></div>'; }
function prtSendOpen(keepSel){ if(!keepSel) PRT_SEND.sel={}; var mine=prtInstalledMachines(); var h='<h2>Send to a printer</h2>';
  if(mine.length){ h+='<p class="small mut">Tick the printers to queue the job on — slicing and the estimate use the first printer you tick.</p>'+prtSendJumpHTML(mine)+prtSendVisible(mine).map(function(mc){ return prtSendCard(mc,false); }).join('')
    +'<div class="row" style="margin-top:6px"><button class="primary" style="min-height:44px" onclick="prtSendChecked()">Send to ticked printers</button><button style="min-height:44px" onclick="closeModal();S.step.print=\'printers\';render()">Not installed — browse the database</button><button style="min-height:44px" onclick="closeModal()">Cancel</button></div>'; }
  else { h+='<p class="small">Install a printer to send your model. Browse the database from the Printers stage and install one first.</p>'
    +'<div class="row" style="margin-top:6px"><button class="primary" style="min-height:44px" onclick="closeModal();S.step.print=\'printers\';render()">Browse the printer database</button><button style="min-height:44px" onclick="closeModal()">Cancel</button></div>'; }
  modal(h); }
function prtSendHere(id){ closeModal(); prtSetMachine(id); var mc=prtMachine(); toast('Model sent to '+mc.name+' — slicing and the estimate now use '+mc.name+'.'); }
function prtSendChecked(){ var ids=Object.keys(PRT_SEND.sel).filter(function(k){ return PRT_SEND.sel[k]; });
  if(!ids.length){ toast('Tick at least one printer, or use “Send here” on a card.'); return; }
  closeModal(); prtSetMachine(ids[0]); ids.forEach(function(id){ prtAssignById(id); });
  toast(ids.length===1? 'Job queued on '+prtMachine().name+'.' : 'Job queued on '+ids.length+' printers — slicing and the estimate use the first ticked.'); render(); }
/* ---------- print popup (Paul 6 Dec 2026) ----------
   Menus only — the bridge (live status + sending G-code) comes once the
   suite is ready. The popup lists the installed printers (same store as
   My printers: prtInstalledMachines) with a checkbox and a status each.
   Statuses are NOT live: every printer shows Off and none is invented —
   no printer is ever shown Available or Busy here. The Print action is
   present but disabled until the bridge exists. No sending code in this
   landing: nothing here calls the send flow and nothing sends G-code. */
var PRT_PRINT_SEL={};
function prtPrintPopup(){ var mine=prtInstalledMachines();
  var h='<h2>Print — choose printers</h2>'
   +'<p class="small mut">Tick the printers to print on. Statuses are not live yet — every printer shows Off until the printer bridge is ready.</p>'
   +(mine.length? mine.map(function(mc){ return '<div class="card" style="margin-bottom:10px"><div class="spread"><div><label class="small" style="display:flex;align-items:center;gap:7px;min-height:44px"><input type="checkbox" style="width:20px;height:20px" '+(PRT_PRINT_SEL[mc.id]?'checked':'')+' onchange="PRT_PRINT_SEL[\''+mc.id+'\']=this.checked"> <b>'+esc(mc.name)+'</b></label></div><span class="chip">Off</span></div><dl class="kv" style="margin-top:5px"><dt>Build volume</dt><dd>'+prtVolStr(mc.vol)+'</dd><dt>Process</dt><dd>'+prtTechChip(mc.row)+'</dd></dl></div>'; }).join('')
    : '<p class="small">No printers installed yet — add one in My printers (Print main stage) or on the Printers stage, then come back here.</p>')
   +'<div class="note" style="margin:10px 0">Live printer status and sending need the printer bridge — coming once the suite is complete. Nothing is sent from here yet.</div>'
   +'<div class="row" style="margin-top:6px"><button class="primary" style="min-height:44px" disabled>Print — needs the printer bridge</button><button style="min-height:44px" onclick="closeModal()">Close</button></div>';
  modal(h); }
/* ---------- farm: installed printers join the fleet (P5) ---------- */
var PRT_FLEET_DB={};
var PRT_FLEET_LEGACY={corexy220:0, enclosed300:1, msla218:2, sls300:3, dmls250:4};
function prtFleetRows(){ var rows=PRT_FLEET.slice();
  prtInstalledMachines().forEach(function(mc){ if(!PRT_FLEET_DB[mc.id]) PRT_FLEET_DB[mc.id]={name:mc.name, process:mc.process, status:'Idle', job:'—', prog:0, mat:'—', mid:mc.id}; else if(PRT_FLEET_DB[mc.id].name!==mc.name) PRT_FLEET_DB[mc.id].name=mc.name; /* v5.18: a rename follows the unit into the fleet */ rows.push(PRT_FLEET_DB[mc.id]); });
  return rows; }
function prtFleetRowFor(id){ var rows=prtFleetRows();
  for(var i=0;i<rows.length;i++){ if(rows[i].mid===id) return rows[i]; }
  if(PRT_FLEET_LEGACY[id]!=null) return PRT_FLEET[PRT_FLEET_LEGACY[id]];
  var mc=null; prtEffectiveMachines().forEach(function(x){ if(x.id===id) mc=x; });
  if(mc){ for(var j=0;j<rows.length;j++){ if(rows[j].name===mc.name) return rows[j]; } }
  return null; }
function prtAssignById(id){ if(!modelLoaded()){ toast('No model loaded — upload a model before assigning the job.'); return; }
  var f=prtFleetRowFor(id); if(!f) return; f.status='Queued'; f.job='PJ-2214 — '+proj().name+' × '+PRT.qty; f.prog=0;
  logEvent('TaskStatusChanged','Print farm: PJ-2214 assigned to '+f.name); }

var prtMissingToasted='';
/* Slicing profile resolution (Paul, 6 Dec 2026 — no single-printer picker):
   an explicitly chosen profile (send popup, Printers stage, FDM fallback)
   wins; with no explicit choice the first installed printer is the slicing
   profile, so the estimate and the slice always read one of your own
   printers; with nothing installed the CoreXY 220 validated profile is the
   fallback. A saved 'corexy220' from v5.14 or earlier is the old default,
   not a choice — the profile restore points (dock / Firebase / cloud sync /
   cross-window) do not restore it, so it resolves here to the first
   installed printer instead. */
function prtMachine(){ var inst=prtInstalledMachines();
  if(PRT.machine){ for(var i=0;i<inst.length;i++) if(inst[i].id===PRT.machine) return inst[i];
    /* legacy: a saved choice from before v5.18 is a model id, not a unit
       iid — the first unit of that model is the same printer. */
    for(var k=0;k<inst.length;k++) if(inst[k].modelId===PRT.machine) return inst[k];
    for(var j=0;j<PRT_MACHINES.length;j++) if(PRT_MACHINES[j].id===PRT.machine) return PRT_MACHINES[j];
    var row=prtDbRow(PRT.machine);
    if(row&&prtMissingToasted!==PRT.machine){ prtMissingToasted=PRT.machine; var nm=row.brand+' '+row.model; setTimeout(function(){ toast(nm+' is not installed on this device yet — showing CoreXY 220 until your printers sync.'); },60); }
    return PRT_MACHINES[0]; }
  if(inst.length) return inst[0];
  return PRT_MACHINES[0]; }
function prtSetMachine(id){ if(id==='__browse__'){ S.step.print='printers'; render(); return; }
  PRT.machine=id; var mc=prtMachine(); PRT.layer=prtLayerFor(mc);
  if(typeof SPL!=='undefined'&&SPL.printer!=='Custom') SPL.printer=id;
  prtSaveProfile();
  logEvent('TaskStatusChanged','Print: machine profile changed — '+mc.name+' ('+(mc.db? prtTechChip(mc.row) : mc.process)+')'); render(); }
function prtCompat(mc){ var m=matById(proj().material);
  if(mc.db){ if(mc.row.tech==='Resin') return null;
    if(mc.row.tech==='Specialist'){
      if(mc.row.sub==='DMLS'){ if(m.melt) return 'The project material ('+m.name+') is a polymer — it cannot run on a DMLS metal profile. Use an FDM, resin or powder profile here, or route the job in PF3DManufacture.'; return null; }
      if(!m.melt) return 'The project material ('+m.name+') is a metal — it cannot run on an SLS/MJF powder profile. Use the DMLS bureau profile here, or route the job in PF3DManufacture.';
      return null; }
    if(!m.melt) return 'The project material ('+m.name+') is a metal — it cannot run on an FDM profile. Use the DMLS bureau profile here, or route the job in PF3DManufacture.';
    var nm2=mc.row.nozzleMax;
    if(nm2==null) return 'Max nozzle temp not published for this printer — check your printer before printing '+m.name+' (prints at '+m.melt+' °C). No compatibility verdict is given against an unpublished figure; you can set the figure under Printers → My figures.';
    if(m.melt>nm2) return m.name+' prints at '+m.melt+' °C — beyond this printer\'s published max nozzle temp of '+nm2+' °C.';
    return null; }
  if(mc.process!=='FDM') return null;
  if(!m.melt) return 'The project material ('+m.name+') is a metal — it cannot run on an FDM profile. Use the DMLS bureau profile here, or route the job in PF3DManufacture.';
  if(mc.mats==='fdm' && m.melt>250) return m.name+' prints at '+m.melt+' °C — beyond this profile\'s validated 250 °C. The Enclosed FDM 300 profile is validated for it.';
  return null; }
function fmtDur(mins){ mins=Math.max(0,Math.round(mins)); return Math.floor(mins/60)+' h '+String(mins%60).padStart(2,'0')+' m'; }
function prtEstimate(){ var mc=prtMachine(), pm=matById(proj().material);
  var m=S.model, vol=(m&&m.vol!=null)? m.vol/1000 : 0, partH=(m&&m.dims)? m.dims[2] : 0;
  var E={mc:mc, vol:vol, partH:partH, layers:null, supCm3:0, coolMins:0};
  if(mc.process==='FDM'){ var stE=(m&&PRT.zones.length)?infStats():null; var infUse=stE? stE.eff : PRT.infill; var wallUse=stE? stE.effWalls : PRT.walls; E.effInfill=infUse; E.effWalls=wallUse; var shellFrac=Math.min(.92,.28+wallUse*.09+infUse/100*.55);
    var od=prtOrientData().filter(function(r){return r.id===PRT.orient;})[0];
    if(od) E.partH=od.h;
    var supF= PRT.support==='None'?0 : PRT.support==='Tree'?0.65 : 1;
    E.supCm3=(od? od.sup : 0)*supF;
    var patF={'Gyroid':1,'Grid':1,'Triangles':1.05,'Lightning':0.55,'Concentric':0.9}[PRT.pattern]||1;
    shellFrac=Math.min(.92,.28+wallUse*.09+(infUse/100*.55)*patF);
    var adhCm3={'Skirt':0.15,'Brim':0.6,'Raft':2.2,'None':0}[PRT.adhesion]||0;
    E.usedCm3=vol*shellFrac+E.supCm3+adhCm3;
    E.grams=E.usedCm3*pm.density; E.matCost=E.grams/1000*(pm.price||0); E.matLabel=pm.name+' (project assignment)';
    E.layers=E.partH? Math.ceil(E.partH/PRT.layer):0; E.machineMins=(E.layers*1.9+18)*(50/Math.max(15,PRT.speed))+(PRT.adhesion==='Raft'?6:0); E.postMins=6; E.setupMins=8; E.perBuild=1; }
  else if(mc.process==='MSLA'){ var supF={'Light':0.12,'Medium':0.18,'Heavy':0.26}[PRT.supLevel]||0.18;
    E.supCm3=vol*supF; E.usedCm3=vol+E.supCm3; E.grams=E.usedCm3*1.12; E.matCost=E.usedCm3/1000*38;
    E.matLabel='Standard resin 405 nm — £38 / L'; E.layers=partH? Math.ceil(partH/PRT.layer):0;
    E.machineMins=E.layers*6.7/60+6; E.postMins=18; E.setupMins=10; E.perBuild=6; }
  else if(mc.process==='SLS'||mc.process==='MJF'){ E.usedCm3=vol*1.35; E.grams=vol*1.01*1.35; E.matCost=E.grams/1000*58;
    E.matLabel='PA12 powder — £58 / kg incl. refresh'; E.machineMins=(mc.process==='SLS'?95:80)+partH*(mc.process==='SLS'?6.5:5.2);
    E.postMins=14; E.setupMins=15; E.coolMins=mc.process==='SLS'?480:300; E.perBuild=mc.process==='SLS'?36:48; }
  else { var mm=matById(proj().material), supF2=PRT.dmlsSup==='Anchor block'?0.22:0.16;
    E.supCm3=vol*supF2; E.usedCm3=vol+E.supCm3; E.grams=E.usedCm3*mm.density;
    E.matCost=E.grams/1000*({'al6082':95,'ss316':120,'ti64':390}[proj().material]||120); E.matLabel=mm.name+' powder';
    E.layers=partH? Math.ceil(partH/PRT.layer):0; E.machineMins=E.layers*0.85+25; E.postMins=145; E.setupMins=20; E.perBuild=12; }
  /* Sliced result (gap 1): when a fresh slice exists for this exact model
     revision + machine + settings, the toolpath replaces the model estimate
     for layers, machine time and material used — so the estimate panel,
     risks, strength and farm all read the sliced result. The override is
     keyed, so any settings change falls back to the model estimate until
     the model is re-sliced. */
  var _sr=PRT_SLICE.result;
  if(_sr&&_sr.key===prtSliceKey()&&_sr.est){ E.sliced=true; E.layers=_sr.parsed.layerCount; E.maxZ=_sr.parsed.maxZ;
    E.usedCm3=_sr.est.usedCm3; E.grams=_sr.est.grams; E.matCost=_sr.est.matCost; E.machineMins=_sr.est.machineMins; E.supCm3=null; }
  E.builds=Math.ceil(PRT.qty/E.perBuild);
  E.machineCostPer=E.builds*E.machineMins/60*mc.rate/PRT.qty;
  E.energyPer=mc.power*(E.builds*E.machineMins/60)*0.24/PRT.qty;
  E.operatorPer=E.builds*(E.setupMins+E.postMins)*18/60/PRT.qty;
  E.unit=E.matCost+E.machineCostPer+E.energyPer+E.operatorPer;
  E.batchTotal=E.unit*PRT.qty;
  E.elapsedBatch=E.builds*(E.machineMins+E.postMins)+E.coolMins;
  E.prodPer=(E.builds*(E.machineMins+E.postMins))/PRT.qty;
  return E; }
/* ---------- paint-on local infill: geometry, stats, painting, G-code ----------
   infPctAt is the single source of truth for "what infill applies here": the
   estimate, the slice preview text and the generated G-code all read it, so a
   painted region cannot show one density and slice another. */
var INF_COLORS=['#ff7a1a','#1e7a44','#1f5fa8','#8a5a00','#b3261e','#0f766e'];
var infCache={key:''};
function infPartH(){ return S.model&&S.model.dims? S.model.dims[2]:0; }
function infTopAt(x,y){ return S.model&&S.model.dims? S.model.dims[2]:0; }
/* Generic inside-test for paint classification: the loaded model's bounding box.
   A true mesh inside-test (raycast/voxelisation of arbitrary triangles) is PLANNED;
   zones are therefore classified against the bbox and the UI says so. */
function infInside(x,y,z){ var m=S.model; if(!m||!m.dims) return false; return Math.abs(x)<=m.dims[0]/2 && Math.abs(y)<=m.dims[1]/2 && z>=0 && z<=m.dims[2]; }
function infDabCovers(d,x,y,z){ var dx=x-d.x, dy=y-d.y; if(d.sph){ var dz=z-d.z; return dx*dx+dy*dy+dz*dz<=d.r*d.r; } return dx*dx+dy*dy<=d.r*d.r && z>=d.z0 && z<=d.z1; }
function infRegionAt(x,y,z){ var pct=PRT.infill, walls=PRT.walls, zi=-1; for(var i=0;i<PRT.zones.length;i++){ var zs=PRT.zones[i]; for(var j=0;j<zs.dabs.length;j++){ if(infDabCovers(zs.dabs[j],x,y,z)){ pct=zs.pct; walls=(zs.walls==null? PRT.walls : zs.walls); zi=i; break; } } } return {pct:pct, walls:walls, zone:zi}; }
function infPctAt(x,y,z){ return infRegionAt(x,y,z); }
function infStats(){ var m=S.model; if(!m||!m.dims) return {eff:PRT.infill, effWalls:PRT.walls, cov:PRT.zones.map(function(){return 0;}), paintedFrac:0};
  var key=(m.checksum||'')+'-e'+(m.editRev||0)+'|'+PRT.zonesVer+'|'+PRT.infill+'|'+PRT.walls;
  if(infCache.key===key) return infCache;
  var partH=m.dims[2], st=3, tot=0, sum=0, sumW=0, painted=0; var cov=PRT.zones.map(function(){return 0;});
  for(var gx=-m.dims[0]/2+st/2; gx<m.dims[0]/2; gx+=st) for(var gy=-m.dims[1]/2+st/2; gy<m.dims[1]/2; gy+=st) for(var gz=st/2; gz<partH; gz+=st){ tot++; var r=infPctAt(gx,gy,gz); sum+=r.pct; sumW+=r.walls; if(r.zone>=0){ cov[r.zone]++; painted++; } }
  var res={key:key, eff: tot? sum/tot : PRT.infill, effWalls: tot? sumW/tot : PRT.walls, cov: cov.map(function(c){return tot? c/tot*100:0;}), paintedFrac: tot? painted/tot*100:0};
  infCache=res; return res; }
function infActiveZone(){ return PRT.zones[Math.min(PRT.paint.zone, PRT.zones.length-1)]||null; }
function infNewZone(){ var pct=PRT.paint.newPct, wl=PRT.paint.newWalls; PRT.zones.push({name:'Zone '+(PRT.zones.length+1), pct:pct, walls:wl, color:INF_COLORS[PRT.zones.length%INF_COLORS.length], dabs:[]}); PRT.paint.zone=PRT.zones.length-1; PRT.zonesVer++; logEvent('TaskStatusChanged','Print: infill zone created at '+pct+'% with '+wl+' walls — paint a region to apply it'); render(); }
function infDelZone(){ var z=infActiveZone(); if(!z) return; PRT.zones.splice(PRT.paint.zone,1); PRT.paint.zone=0; PRT.zonesVer++; logEvent('TaskStatusChanged','Print: infill zone removed — '+z.name); render(); }
function infClearPaint(){ PRT.zones=[]; PRT.paint.zone=0; PRT.zonesVer++; logEvent('TaskStatusChanged','Print: all painted infill zones cleared — whole part back to base '+PRT.infill+'%'); render(); }
function infQuick(kind){ var m=S.model; if(!m||!m.dims){ toast('No model loaded — upload a model to paint zones on it.'); return; }
  var partH=m.dims[2], rr=Math.min(m.dims[0],m.dims[1]);
  function findOr(name,pct,walls,color){ for(var i=0;i<PRT.zones.length;i++) if(PRT.zones[i].name===name) return PRT.zones[i]; var z={name:name,pct:pct,walls:walls,color:color,dabs:[]}; PRT.zones.push(z); return z; }
  if(kind==='boss'){ var zb=findOr('Centre reinforcement',60,5,'#ff7a1a'); zb.pct=60; zb.walls=5; zb.dabs=[{x:0,y:0,r:rr*0.20,z0:0,z1:partH},{x:rr*0.14,y:rr*0.10,r:rr*0.12,z0:0,z1:partH},{x:-rr*0.14,y:-rr*0.10,r:rr*0.12,z0:0,z1:partH},{x:rr*0.14,y:-rr*0.10,r:rr*0.12,z0:0,z1:partH},{x:-rr*0.14,y:rr*0.10,r:rr*0.12,z0:0,z1:partH}]; PRT.paint.zone=PRT.zones.indexOf(zb); }
  else { var zl=findOr('Lightened ends',10,2,'#4da3ff'); zl.pct=10; zl.walls=2; var ex=m.dims[0]*0.36, ey=m.dims[1]*0.22, z1=partH*0.4; zl.dabs=[{x:-ex,y:0,r:rr*0.13,z0:0,z1:z1},{x:ex,y:0,r:rr*0.13,z0:0,z1:z1},{x:-ex,y:ey,r:rr*0.11,z0:0,z1:z1},{x:ex,y:-ey,r:rr*0.11,z0:0,z1:z1}]; PRT.paint.zone=PRT.zones.indexOf(zl); }
  PRT.zonesVer++; logEvent('TaskStatusChanged','Print: quick infill zone painted — '+(kind==='boss'?'centre reinforced at 60%':'ends lightened to 10%')); render(); }
function infZonePctLive(v){ var z=infActiveZone(); if(!z) return; z.pct=Number(v); PRT.zonesVer++; var l=document.getElementById('infZonePctVal'); if(l) l.textContent=v; }
function infZoneWallsLive(v){ var z=infActiveZone(); if(!z) return; z.walls=Number(v); PRT.zonesVer++; var l=document.getElementById('infZoneWallsVal'); if(l) l.textContent=v; var t=document.getElementById('infZoneWallsMm'); if(t) t.textContent=fmt(Number(v)*0.45,2); }
/* ----- painting canvases: plan (X–Y) and section (X–Z through the bore) ----- */
var INF_MOUSE=null, INF_DOWN=null, INF_LAST=null;
function infScale(c, isSec){ var m=S.model; if(!m||!m.dims) return 1; var s=Math.min((c.width-40)/m.dims[0], (c.height-40)/(isSec? m.dims[2]: m.dims[1]), 5); return s>0? s:1; }
function infPlanXY(e,c){ var r=c.getBoundingClientRect(); var px=(e.clientX-r.left)*c.width/r.width, py=(e.clientY-r.top)*c.height/r.height; var s=infScale(c,false); return {x:(px-c.width/2)/s, y:(c.height/2-py)/s, px:px, py:py}; }
function infSecXZ(e,c){ var r=c.getBoundingClientRect(); var px=(e.clientX-r.left)*c.width/r.width, py=(e.clientY-r.top)*c.height/r.height; var s=infScale(c,true); return {x:(px-c.width/2)/s, z:(c.height-15-py)/s, px:px, py:py}; }
function infDabAlpha(d, sphPt){ var P=PRT.paint; if(P.view==='xray') return .5; if(P.view==='surface'){ if(sphPt) return .5; return d.z1>=infTopAt(d.x,d.y)-4.5? .5 : 0; }
  if(sphPt) return Math.abs(P.z-sphPt.z)<=sphPt.r? .55 : .07; return (P.z>=d.z0&&P.z<=d.z1)? .55 : .07; }
function drawInfPlan(){ var c=document.getElementById('infPlan'); if(!c) return; var x=c.getContext('2d'); var m=S.model, P=PRT.paint; if(!m||!m.dims) return; var s=infScale(c,false);
  function X(v){ return c.width/2+v*s; } function Y(v){ return c.height/2-v*s; }
  x.clearRect(0,0,c.width,c.height); x.fillStyle='#f2f3f5'; x.fillRect(0,0,c.width,c.height);
  x.strokeStyle='#d8dce1'; x.lineWidth=1;
  for(var gx=-Math.floor(m.dims[0]/20)*10; gx<=m.dims[0]/2; gx+=10){ x.beginPath(); x.moveTo(X(gx),0); x.lineTo(X(gx),c.height); x.stroke(); }
  for(var gy=-Math.floor(m.dims[1]/20)*10; gy<=m.dims[1]/2; gy+=10){ x.beginPath(); x.moveTo(0,Y(gy)); x.lineTo(c.width,Y(gy)); x.stroke(); }
  x.beginPath(); x.rect(X(-m.dims[0]/2),Y(m.dims[1]/2),m.dims[0]*s,m.dims[1]*s);
  x.fillStyle= P.view==='xray'? 'rgba(69,75,83,.30)' : '#dde1e6'; x.fill(); x.strokeStyle='#454b53'; x.lineWidth=1.4; x.stroke();
  PRT.zones.forEach(function(z){ z.dabs.forEach(function(d){ var a=infDabAlpha(d, d.sph? d : null); if(a<=0) return; x.globalAlpha=a; x.fillStyle=z.color; x.beginPath(); x.arc(X(d.x),Y(d.y),Math.max(2,d.r*s),0,7); x.fill(); }); });
  x.globalAlpha=1;
  if(INF_MOUSE&&INF_MOUSE.plan){ x.beginPath(); x.arc(INF_MOUSE.px,INF_MOUSE.py,P.brush/2*s,0,7); x.strokeStyle= P.tool==='erase'? '#ff5f57':'#ff7a1a'; x.lineWidth=1.6; x.stroke(); }
  x.fillStyle='#454b53'; x.font='11px sans-serif'; x.fillText(P.view==='section'? ('Section at Z '+fmt(P.z,1)+' mm — painting lands in this slice') : P.view==='xray'? 'X-ray — interior paint shows through the part' : 'Plan view of the loaded model — outline is its bounding box', 10, 18); }
function drawInfSec(){ var c=document.getElementById('infSec'); if(!c) return; var x=c.getContext('2d'); var m=S.model, P=PRT.paint; if(!m||!m.dims) return; var s=infScale(c,true), partH=m.dims[2];
  function X(v){ return c.width/2+v*s; } function Z(v){ return c.height-15-v*s; }
  x.clearRect(0,0,c.width,c.height); x.fillStyle='#f2f3f5'; x.fillRect(0,0,c.width,c.height);
  x.strokeStyle='#d8dce1'; for(var gz=0;gz<=partH;gz+=10){ x.beginPath(); x.moveTo(0,Z(gz)); x.lineTo(c.width,Z(gz)); x.stroke(); }
  x.globalAlpha= P.view==='xray'? .8 : 1; x.fillStyle='#dde1e6'; x.strokeStyle='#454b53'; x.lineWidth=1.3;
  x.beginPath(); x.rect(X(-m.dims[0]/2),Z(partH),m.dims[0]*s,partH*s); x.fill(); x.stroke();
  x.globalAlpha=1;
  x.strokeStyle='#68707a'; x.beginPath(); x.moveTo(0,Z(0)); x.lineTo(c.width,Z(0)); x.stroke();
  PRT.zones.forEach(function(z){ z.dabs.forEach(function(d){ if(d.sph){ var a=infDabAlpha(null,d); x.globalAlpha=a; x.fillStyle=z.color; x.beginPath(); x.arc(X(d.x),Z(d.z),Math.max(2,d.r*s),0,7); x.fill(); }
    else if(Math.abs(d.y)<=d.r){ var a2=infDabAlpha(d,null); if(a2<=0) return; x.globalAlpha=a2; x.fillStyle=z.color; x.fillRect(X(d.x-d.r),Z(d.z1),(d.r*2)*s,(d.z1-d.z0)*s); } }); });
  x.globalAlpha=1;
  x.save(); x.setLineDash([6,4]); x.strokeStyle='#ff7a1a'; x.lineWidth=1.4; x.beginPath(); x.moveTo(0,Z(P.z)); x.lineTo(c.width,Z(P.z)); x.stroke(); x.restore();
  x.fillStyle='#8a5a00'; x.font='11px sans-serif'; x.fillText('Section plane Z '+fmt(P.z,1)+' mm', 10, Math.max(12,Z(P.z)-6));
  x.fillStyle='#454b53'; x.fillText('Cross-section at Y = 0 through the loaded model — paint here to place infill inside the part', 10, 18);
  if(INF_MOUSE&&INF_MOUSE.sec){ x.beginPath(); x.arc(INF_MOUSE.px,INF_MOUSE.py,P.brush/2*s,0,7); x.strokeStyle= P.tool==='erase'? '#ff5f57':'#ff7a1a'; x.lineWidth=1.6; x.stroke(); } }
function drawInf(){ drawInfPlan(); drawInfSec(); }
function infTotalDabs(){ return PRT.zones.reduce(function(a,z){return a+z.dabs.length;},0); }
function infPaintPlan(pt){ var P=PRT.paint, partH=infPartH();
  if(P.tool==='erase'){ var r=P.brush/2; PRT.zones.forEach(function(z){ z.dabs=z.dabs.filter(function(d){ var dx=d.x-pt.x, dy=d.y-pt.y; return dx*dx+dy*dy>Math.pow(r+d.r*.4,2); }); }); PRT.zonesVer++; drawInf(); return; }
  var z=infActiveZone(); if(!z){ toast('Create a zone first — set its infill % and walls above, then paint.'); return; }
  if(INF_LAST&&INF_LAST.zone===z){ var dx=pt.x-INF_LAST.x, dy=pt.y-INF_LAST.y; if(dx*dx+dy*dy<Math.pow(P.brush*.3,2)) return; }
  if(infTotalDabs()>800){ toast('Paint limit reached for this part — erase or clear a zone to keep painting.'); return; }
  var r2=P.brush/2, z0=0, z1=partH;
  if(P.reach==='band'){ z0=Math.max(0,P.z-P.brush/2); z1=Math.min(partH,P.z+P.brush/2); }
  else if(P.reach==='top'){ z1=infTopAt(pt.x,pt.y); z0=Math.max(0,z1-4); }
  z.dabs.push({x:Math.round(pt.x*10)/10, y:Math.round(pt.y*10)/10, r:r2, z0:Math.round(z0*10)/10, z1:Math.round(z1*10)/10});
  INF_LAST={zone:z,x:pt.x,y:pt.y}; PRT.zonesVer++; drawInf(); }
function infPaintSec(pt){ var P=PRT.paint, partH=infPartH();
  if(pt.z<0||pt.z>partH) return;
  if(P.tool==='erase'){ var r=P.brush/2; PRT.zones.forEach(function(z){ z.dabs=z.dabs.filter(function(d){ var cz=d.sph? d.z : (d.z0+d.z1)/2, dx=d.x-pt.x, dz=cz-pt.z; return dx*dx+dz*dz>Math.pow(r+d.r*.4,2); }); }); PRT.zonesVer++; drawInf(); return; }
  var z2=infActiveZone(); if(!z2){ toast('Create a zone first — set its infill % and walls above, then paint.'); return; }
  if(INF_LAST&&INF_LAST.zone===z2&&INF_LAST.sec){ var dx=pt.x-INF_LAST.x, dz=pt.z-INF_LAST.z; if(dx*dx+dz*dz<Math.pow(P.brush*.3,2)) return; }
  if(infTotalDabs()>800){ toast('Paint limit reached for this part — erase or clear a zone to keep painting.'); return; }
  z2.dabs.push({sph:1, x:Math.round(pt.x*10)/10, y:0, z:Math.round(pt.z*10)/10, r:P.brush/2});
  INF_LAST={zone:z2,sec:1,x:pt.x,z:pt.z}; PRT.zonesVer++; drawInf(); }
function infBind(){ if(!modelLoaded()) return; var plan=document.getElementById('infPlan'), sec=document.getElementById('infSec'); if(!plan||!sec) return;
  function wire(c, conv, paint, isPlan){ c.addEventListener('pointerdown',function(e){ e.preventDefault(); try{c.setPointerCapture(e.pointerId);}catch(err){} INF_DOWN=c; INF_LAST=null; paint(conv(e,c)); });
    c.addEventListener('pointermove',function(e){ var pt=conv(e,c); INF_MOUSE={px:pt.px, py:pt.py, plan:isPlan, sec:!isPlan}; if(INF_DOWN===c) paint(pt); else drawInf(); });
    function up(){ if(INF_DOWN===c){ INF_DOWN=null; INF_LAST=null; render(); } }
    c.addEventListener('pointerup',up); c.addEventListener('pointercancel',up);
    c.addEventListener('pointerleave',function(){ INF_MOUSE=null; if(!INF_DOWN) drawInf(); }); }
  wire(plan, infPlanXY, infPaintPlan, true); wire(sec, infSecXZ, infPaintSec, false); drawInf(); }
/* ================= Print slicing — CuraEngine (gap 1) =================
   Real slicing, v5.2: CuraEngine 4.6.1-era via cura-wasm@1.5.2 (pinned;
   upstream archived Jun 2023), vendored as a separate replaceable module
   under src/vendor/cura/ (raw 1,256,107-byte .wasm + Emscripten loader +
   base definitions + this app's slice worker). The engine is AGPL-3.0 —
   it is never inlined into the app bundle, and Paul's legal decision is
   still needed before shipping (see src/vendor/cura/README.md).
   Spike quirks honoured (all evidenced 6 Dec 2026):
   (Q1) ONE slice per worker — a fresh worker per slice, terminated after;
   (Q2) the G-code file header is placeholders (;TIME:6666, ;Filament used:
   0m) — time/filament come ONLY from the metadata callback and from
   parsing the toolpath, never the header; (Q3) override scoping is strict
   and silent — global settings unscoped, extruder settings (material_*)
   with scope 'e0'; (Q4) machine_center_is_zero=false so the model is
   centred on the bed; (Q5) nested meshes carve, not fill — only the real
   shared-model solid is exported, behind the Mesh validity gate.
   FDM ONLY: CuraEngine cannot produce resin/MSLA output — the 65 resin
   printers need a separate solution, and Print refuses resin slicing
   rather than faking it. Painted infill/wall zones are honoured as the
   volume-weighted effective global settings in the toolpath; per-region
   densities inside the G-code are an open item (raw command string,
   unproven — not attempted here). */
var PRT_SLICE={worker:null, busy:false, phase:'', progress:0, result:null, error:'', viewLayer:0, autoDownload:false, _def:null, startedAt:0};
var PRT_SLICER_DEFS=null; /* cached {printer, extruder} base definition texts */
var PRT_SLICER_ENGINE='src/vendor/cura/'; /* worker + wasm + defs, relative to the page */
var PRT_SLICE_FILAMENT_DIA=1.75; /* mm — 1.75 mm filament for every FDM printer in the database; the fdmextruder base def defaults to 2.85, so the slice overrides it (scope e0) */
var PRT_GCODE_TYPES={'WALL-OUTER':1,'WALL-INNER':2,'SKIN':3,'FILL':4,'SKIRT':5,'SUPPORT':6,'SUPPORT-INTERFACE':6,'PRIME-TOWER':7};
function prtSliceKey(){ var m=S.model; if(!m) return '';
  return (m.checksum||'model')+'-e'+(m.editRev||0)+'|'+prtMachine().id+'|'+PRT.layer+'|'+PRT.infill+'|'+PRT.walls+'|'+PRT.pattern+'|'+PRT.speed+'|'+PRT.support+'|'+PRT.adhesion+'|'+PRT.orient+'|'+proj().material+'|z'+PRT.zonesVer; }
function prtOrientAngles(id){ var d={'Flat (as designed)':[0,0],'On edge (X)':[Math.PI/2,0],'On edge (Y)':[0,Math.PI/2],'Flipped (top down)':[Math.PI,0],'Angled 45° (X)':[Math.PI/4,0]}; return d[id]||[0,0]; }
/* Clip every triangle to the bed plane (z >= 0) in the loaded model's own
   frame — Sutherland–Hodgman against z=0, fan-triangulating the clipped
   polygon. This is exactly what CuraEngine does with below-bed geometry
   (it clips it), done here so the export's bed position is exact: the
   plate bottom sits at Z=0 and the dome top at its true height, instead
   of the export floating on the lowest surviving junk vertex (the bracket
   soup's filler side-wall ring at z=-0.16 lifted the whole export 0.16 mm).
   Nested solids stay nested, so the engine still carves them (the bracket
   bore stays hollow); a model entirely below the bed is handed over whole
   and the engine clips it. */
function prtClipBed(t){ var out=[];
  for(var q=0;q<t.length;q+=9){
    var p=[[t[q],t[q+1],t[q+2]],[t[q+3],t[q+4],t[q+5]],[t[q+6],t[q+7],t[q+8]]], c=[];
    for(var e=0;e<3;e++){ var a=p[e], b=p[(e+1)%3], aIn=a[2]>=0, bIn=b[2]>=0;
      if(aIn) c.push(a);
      if(aIn!==bIn){ var u=a[2]/(a[2]-b[2]); c.push([a[0]+(b[0]-a[0])*u, a[1]+(b[1]-a[1])*u, 0]); } }
    if(c.length<3) continue;
    for(var f=1;f<c.length-1;f++) out.push(c[0][0],c[0][1],c[0][2], c[f][0],c[f][1],c[f][2], c[f+1][0],c[f+1][1],c[f+1][2]); }
  return out; }
/* Export the shared model as oriented solid geometry: the same Rx-then-Ry
   rotation prtOrientMeasure scores, centred in X/Y (the engine centres
   the model on the bed anyway with machine_center_is_zero=false) and
   translated so the lowest point sits on the bed (min Z = 0), as the
   estimate and the viewport assume. Below-bed geometry is clipped to the
   bed plane first (prtClipBed) — never lifted onto the bed, which would
   make the bracket soup's filler printable and fill its bore. A model
   floating above the bed (min Z > 0) drops onto it; a model straddling
   the bed keeps its straddling triangles, clipped, and the engine slices
   them from the bed up. */
function prtOrientedTris(){ var m=S.model, t=m.tris;
  var kept=prtClipBed(t);
  if(!kept.length) kept=Array.prototype.slice.call(t); /* model entirely below the bed: hand it over whole and let the engine clip */
  var n=kept.length;
  var a=prtOrientAngles(PRT.orient), rx=a[0], ry=a[1];
  var cx=(m.mn[0]+m.mx[0])/2, cy=(m.mn[1]+m.mx[1])/2, cz=(m.mn[2]+m.mx[2])/2;
  var sx=Math.sin(rx), cxr=Math.cos(rx), sy=Math.sin(ry), cyr=Math.cos(ry);
  var out=new Float32Array(n), minX=1e18, maxX=-1e18, minY=1e18, maxY=-1e18, minZ=1e18;
  for(var i=0;i<n;i+=3){ var x=kept[i]-cx, y=kept[i+1]-cy, z=kept[i+2]-cz;
    var y1=y*cxr-z*sx, z1=y*sx+z*cxr; var x2=x*cyr+z1*sy, z2=-x*sy+z1*cyr;
    out[i]=x2; out[i+1]=y1; out[i+2]=z2;
    if(x2<minX)minX=x2; if(x2>maxX)maxX=x2; if(y1<minY)minY=y1; if(y1>maxY)maxY=y1; if(z2<minZ)minZ=z2; }
  var ox=(minX+maxX)/2, oy=(minY+maxY)/2;
  for(var j=0;j<n;j+=3){ out[j]-=ox; out[j+1]-=oy; out[j+2]-=minZ; }
  return out; }
function prtStlExport(tris){ var n=tris.length/9, buf=new ArrayBuffer(84+n*50), dv=new DataView(buf);
  var name='PF3D Studio slice'; for(var i=0;i<name.length&&i<80;i++) dv.setUint8(i, name.charCodeAt(i));
  dv.setUint32(80, n, true);
  var o=84;
  for(var t=0;t<n;t++){ var ax=tris[t*9],ay=tris[t*9+1],az=tris[t*9+2], bx=tris[t*9+3],by=tris[t*9+4],bz=tris[t*9+5], cx2=tris[t*9+6],cy2=tris[t*9+7],cz2=tris[t*9+8];
    var ux=bx-ax,uy=by-ay,uz=bz-az, vx=cx2-ax,vy=cy2-ay,vz=cz2-az;
    var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx, len=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;
    dv.setFloat32(o, nx/len, true); dv.setFloat32(o+4, ny/len, true); dv.setFloat32(o+8, nz/len, true);
    for(var k=0;k<9;k++) dv.setFloat32(o+12+k*4, tris[t*9+k], true);
    dv.setUint16(o+48, 0, true); o+=50; }
  return buf; }
function prtCuraBaseDefs(){ if(PRT_SLICER_DEFS) return Promise.resolve(PRT_SLICER_DEFS);
  return Promise.all([fetch(PRT_SLICER_ENGINE+'fdmprinter.def.json').then(function(r){ if(!r.ok) throw new Error('fdmprinter.def.json HTTP '+r.status); return r.text(); }),
    fetch(PRT_SLICER_ENGINE+'fdmextruder.def.json').then(function(r){ if(!r.ok) throw new Error('fdmextruder.def.json HTTP '+r.status); return r.text(); })])
  .then(function(a){ PRT_SLICER_DEFS={printer:a[0], extruder:a[1]}; return PRT_SLICER_DEFS; }); }
function prtCuraDefSet(def, key, value){ var cats=def.settings||{}; for(var c in cats){ var ch=cats[c]&&cats[c].children; if(ch&&ch[key]){ ch[key].default_value=value; return true; } } return false; }
/* Per-printer .def.json, generated from the database row (or the PF3D
   validated profile): build volume, nozzle, heated bed and centring go in
   the definition itself — the job settings (layer height, walls, infill,
   temperatures, supports, adhesion) travel as -s overrides instead. */
function prtCuraDefFor(mc, basePrinterText, baseExtruderText){
  var row=mc.db? mc.row : null, vol=mc.vol||[220,220,250], nozzle=0.4;
  if(row&&row.nozzle&&row.nozzle.length) nozzle=row.nozzle[0];
  var heated=true; if(row) heated=(row.bedMax!=null&&row.bedMax>0);
  var brand=row? row.brand : 'PF3D', printer, extruder;
  try{ printer=JSON.parse(basePrinterText); }catch(e){ return {error:'Base printer definition is not valid JSON: '+e.message}; }
  try{ extruder=JSON.parse(baseExtruderText); }catch(e){ return {error:'Base extruder definition is not valid JSON: '+e.message}; }
  printer.name=mc.name; if(!printer.metadata) printer.metadata={}; printer.metadata.manufacturer=brand; printer.metadata.id=mc.id;
  prtCuraDefSet(printer,'machine_width', vol[0]);
  prtCuraDefSet(printer,'machine_depth', vol[1]);
  prtCuraDefSet(printer,'machine_height', (vol[2]==null?1000:vol[2]));
  prtCuraDefSet(printer,'machine_center_is_zero', false);
  prtCuraDefSet(printer,'machine_heated_bed', heated);
  prtCuraDefSet(printer,'machine_nozzle_size', nozzle);
  prtCuraDefSet(extruder,'machine_nozzle_size', nozzle);
  prtCuraDefSet(extruder,'material_diameter', PRT_SLICE_FILAMENT_DIA);
  return {printer:JSON.stringify(printer), extruder:JSON.stringify(extruder), nozzle:nozzle, heated:heated, belt:(vol[2]==null)}; }
/* Overrides for the slice, with the spike-proven scoping (Q3): global
   settings unscoped, extruder settings (material_*, nozzle) with scope e0.
   Infill and walls use the volume-weighted effective values, so painted
   zones are honoured in the toolpath at their blended density. */
function prtSliceOverrides(mc){ var pm=matById(proj().material), E=prtEstimate(), def=PRT_SLICE._def||{nozzle:0.4, heated:true};
  var o=[];
  function g(k,v){ o.push({key:k, value:String(v)}); }
  function e(k,v){ o.push({key:k, value:String(v), scope:'e0'}); }
  var nozzle=def.nozzle||0.4;
  g('layer_height', PRT.layer); g('layer_height_0', PRT.layer);
  g('wall_line_count', Math.max(1, Math.round(E.effWalls==null?PRT.walls:E.effWalls)));
  g('wall_line_width', nozzle);
  g('infill_sparse_density', Math.max(0, Math.min(100, Math.round(E.effInfill==null?PRT.infill:E.effInfill))));
  g('infill_pattern', ({Gyroid:'gyroid',Grid:'grid',Triangles:'triangles',Lightning:'lightning',Concentric:'concentric'})[PRT.pattern]||'gyroid');
  g('top_layers', 4); g('bottom_layers', 4);
  g('support_enable', PRT.support==='None'?'false':'true');
  if(PRT.support==='Tree') g('support_structure', 'tree');
  g('adhesion_type', ({Skirt:'skirt',Brim:'brim',Raft:'raft',None:'none'})[PRT.adhesion]||'skirt');
  g('speed_print', PRT.speed);
  e('machine_nozzle_size', nozzle);
  e('material_diameter', PRT_SLICE_FILAMENT_DIA);
  e('material_print_temperature', (pm.melt||200));
  if(def.heated) e('material_bed_temperature', 60);
  return o; }
function prtSliceFail(msg){ if(PRT_SLICE.worker){ try{ PRT_SLICE.worker.terminate(); }catch(e){} PRT_SLICE.worker=null; }
  PRT_SLICE.busy=false; PRT_SLICE.phase=''; PRT_SLICE.error=msg||'Slicing failed.';
  logEvent('TaskStatusChanged','Print: slice failed — '+PRT_SLICE.error);
  toast('Slicing failed — '+PRT_SLICE.error); render(); }
function prtSliceProgressUI(){ var bar=document.getElementById('prtSliceBar'); if(bar) bar.style.width=Math.round(PRT_SLICE.progress*100)+'%';
  var pc=document.getElementById('prtSlicePct'); if(pc) pc.textContent=Math.round(PRT_SLICE.progress*100)+'%';
  var ph=document.getElementById('prtSlicePhase'); if(ph) ph.textContent=PRT_SLICE.phase; }
function prtSliceStart(opts){ opts=opts||{};
  if(!modelLoaded()){ toast('No model loaded — upload a model before slicing.'); return; }
  var mc=prtMachine();
  if(mc.process!=='FDM'){ toast('This profile ('+mc.process+') cannot be sliced in this version — the slicing engine is FDM-only; resin/MSLA output needs a separate solution.'); return; }
  if(PRT_SLICE.busy){ toast('A slice is already running — cancel it first, or wait for it to finish.'); if(S.step.print!=='slice') setStep('print','slice'); return; }
  var key=prtSliceKey();
  if(PRT_SLICE.result&&PRT_SLICE.result.key===key&&!opts.force){ setStep('print','slice'); return; }
  PRT_SLICE.busy=true; PRT_SLICE.phase='Preparing model…'; PRT_SLICE.progress=0; PRT_SLICE.error=''; PRT_SLICE.result=null; PRT_SLICE.autoDownload=!!opts.autoDownload;
  if(S.step.print!=='slice') setStep('print','slice'); else render();
  var stl;
  try{ stl=prtStlExport(prtOrientedTris()); }catch(e){ prtSliceFail('Could not prepare the model for slicing: '+e.message); return; }
  prtCuraBaseDefs().then(function(base){
    var def=prtCuraDefFor(mc, base.printer, base.extruder);
    if(def.error){ prtSliceFail(def.error); return; }
    PRT_SLICE._def=def;
    var worker;
    try{ worker=new Worker(PRT_SLICER_ENGINE+'cura-worker.js'); }catch(e){ prtSliceFail('Could not start the slicing worker: '+e.message); return; }
    PRT_SLICE.worker=worker; PRT_SLICE.startedAt=Date.now(); PRT_SLICE.phase='Loading slicing engine…';
    worker.onmessage=function(ev){ prtSliceOnMessage(ev, mc, key); };
    worker.onerror=function(ev){ prtSliceFail('Slicing worker failed to load ('+((ev&&ev.message)||'could not load '+PRT_SLICER_ENGINE+'cura-worker.js')+') — the engine files may not have deployed yet.'); };
    worker.postMessage({type:'slice', stl:stl, printerDef:def.printer, extruderDef:def.extruder, overrides:prtSliceOverrides(mc), verbose:false});
  }).catch(function(e){ prtSliceFail('Could not load the printer definitions: '+(e&&e.message?e.message:e)); }); }
function prtSliceCancel(){ if(PRT_SLICE.worker){ try{ PRT_SLICE.worker.terminate(); }catch(e){} PRT_SLICE.worker=null; }
  PRT_SLICE.busy=false; PRT_SLICE.phase=''; PRT_SLICE.progress=0;
  logEvent('TaskStatusChanged','Print: slice cancelled by Paul');
  toast('Slice cancelled — the worker was stopped. Slice again when ready.'); render(); }
function prtSliceOnMessage(ev, mc, key){ var d=ev.data||{};
  if(d.type==='status'){ PRT_SLICE.phase=d.text||''; prtSliceProgressUI(); return; }
  if(d.type==='progress'){ PRT_SLICE.progress=d.value||0; PRT_SLICE.phase='Slicing… '+Math.round((d.value||0)*100)+'%'; prtSliceProgressUI(); return; }
  if(d.type==='error'){ prtSliceFail(d.message||'The slicing engine reported an error.'); return; }
  if(d.type!=='done') return;
  var worker=PRT_SLICE.worker; PRT_SLICE.worker=null;
  if(worker){ try{ worker.terminate(); }catch(e){} } /* Q1: one slice per worker — this worker is done */
  var text=''; try{ text=new TextDecoder().decode(d.gcode); }catch(e){ text=''; }
  if(!text){ prtSliceFail('The slicing engine returned no G-code.'); return; }
  var parsed=prtGcodeParse(text, PRT_SLICE_FILAMENT_DIA), meta=d.metadata||{};
  if(!parsed.layerCount){ prtSliceFail('The slicing engine returned G-code with no layers.'); return; }
  var est=prtSlicedEstimate(meta, parsed, mc);
  PRT_SLICE.busy=false; PRT_SLICE.progress=1; PRT_SLICE.phase='';
  PRT_SLICE.result={key:key, gcode:text, gcodeBytes:(d.gcode&&d.gcode.byteLength)||text.length, metadata:meta, parsed:parsed, est:est, machine:mc.name, machineId:mc.id, process:mc.process, material:matById(proj().material).name, revision:proj().rev, modelName:S.model?S.model.name:'', belt:!!(PRT_SLICE._def&&PRT_SLICE._def.belt), hash:prtSliceHash(text), ms:Date.now()-PRT_SLICE.startedAt};
  PRT_SLICE.viewLayer=0; PRT.layerView=1;
  logEvent('AssetRevisionCreated','Print: sliced '+PRT_SLICE.result.modelName+' on '+mc.name+' — '+parsed.layerCount+' layers, '+fmt(est.grams,0)+' g, '+fmtDur(est.machineMins)+' (toolpath), £'+fmt(est.unit,2)+' / part');
  toast('Sliced — '+parsed.layerCount+' layers · '+fmt(est.grams,0)+' g · '+fmtDur(est.machineMins)+' · £'+fmt(est.unit,2)+' / part (from the toolpath).');
  if(PRT_SLICE.autoDownload){ PRT_SLICE.autoDownload=false; prtGcodeDownload(); }
  render(); }
/* Parse the G-code the engine actually emitted: per-layer extrusion
   segments (for the layer preview), total extruded length, layer count.
   E is absolute and resets on G92 / retracts without XY, so lastE is
   updated on every E-bearing move and only a rising E with an XY move
   counts as extrusion. A layer's Z travel is emitted at the end of the
   previous layer (under ;MESH:NONMESH), so layer Z is (n+1) x layer
   height — uniform, because layer_height_0 is set equal to layer_height. */
function prtGcodeParse(text, filamentDia){ var lines=text.split('\n');
  var layers=[], cur=null, curType='', x=0, y=0, lastE=0, lastZ=null, totalE=0, types={};
  var reX=/\bX(-?[\d.]+)/, reY=/\bY(-?[\d.]+)/, reZ=/\bZ(-?[\d.]+)/, reE=/\bE(-?[\d.]+)/;
  var dia=filamentDia||PRT_SLICE_FILAMENT_DIA, area=Math.PI*Math.pow(dia/2,2);
  for(var i=0;i<lines.length;i++){ var ln=lines[i], m;
    if((m=/^;LAYER:(\d+)/.exec(ln))){ cur={n:+m[1], z:(+m[1]+1)*PRT.layer, zSeen:lastZ, segs:[], eLen:0, types:{}}; layers.push(cur); continue; }
    if((m=/^;TYPE:(\S+)/.exec(ln))){ curType=m[1]; continue; }
    if(/^G92\b/.test(ln)){ var ge=reE.exec(ln); if(ge) lastE=+ge[1]; continue; }
    if(/^G[01]\b/.test(ln)){ var xm=reX.exec(ln), ym=reY.exec(ln), zm=reZ.exec(ln), em=reE.exec(ln);
      if(zm) lastZ=+zm[1];
      if(xm&&ym){ var nx=+xm[1], ny=+ym[1];
        if(em&&cur){ var e=+em[1];
          if(e>lastE&&(nx!==x||ny!==y)){ var code=PRT_GCODE_TYPES[curType]||0; cur.segs.push(x,y,nx,ny,code); cur.eLen+=e-lastE; totalE+=e-lastE; cur.types[curType]=(cur.types[curType]||0)+1; types[curType]=(types[curType]||0)+1; }
          lastE=e; }
        x=nx; y=ny; }
      else if(em){ lastE=+em[1]; } } }
  var maxZ=layers.length? layers[layers.length-1].z : 0;
  return {layers:layers, layerCount:layers.length, totalE:totalE, filamentMm3:totalE*area, maxZ:maxZ, types:types, lines:lines.length}; }
/* Estimates recomputed from the sliced toolpath: filament and print time
   from the engine metadata callback (never the file header), grams from
   the filament volume at the project material's density, cost from the
   same rates prtEstimate uses. The toolpath total already includes
   supports and skirt, so no separate support split is reported. */
function prtSlicedEstimate(meta, parsed, mc){ var pm=matById(proj().material);
  var E=prtEstimate();
  var filamentMm3=(meta&&meta.filamentUsage!=null)? meta.filamentUsage : parsed.filamentMm3;
  var printSecs=(meta&&meta.printTime!=null)? meta.printTime : 0;
  E.sliced=true; E.layers=parsed.layerCount; E.maxZ=parsed.maxZ;
  E.usedCm3=filamentMm3/1000; E.grams=E.usedCm3*pm.density;
  E.matCost=E.grams/1000*(pm.price||0);
  E.machineMins=printSecs/60; E.supCm3=null;
  E.builds=Math.ceil(PRT.qty/E.perBuild);
  E.machineCostPer=E.builds*E.machineMins/60*mc.rate/PRT.qty;
  E.energyPer=mc.power*(E.builds*E.machineMins/60)*0.24/PRT.qty;
  E.operatorPer=E.builds*(E.setupMins+E.postMins)*18/60/PRT.qty;
  E.unit=E.matCost+E.machineCostPer+E.energyPer+E.operatorPer;
  E.batchTotal=E.unit*PRT.qty;
  E.elapsedBatch=E.builds*(E.machineMins+E.postMins)+E.coolMins;
  E.prodPer=(E.builds*(E.machineMins+E.postMins))/PRT.qty;
  E.toolpath={filamentMm3:filamentMm3, eMm:parsed.totalE, printSecs:printSecs, lines:parsed.lines, types:parsed.types};
  return E; }
function prtSliceHash(s){ var h1=0x811c9dc5; for(var i=0;i<s.length;i++){ h1^=s.charCodeAt(i); h1=Math.imul(h1,0x01000193)>>>0; } return ('0000000'+h1.toString(16)).slice(-8); }
function prtFileStem(){ var nm=S.model? S.model.name.replace(/\.[^.]+$/,'') : proj().name; return String(nm).replace(/[^A-Za-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'model'; }
/* G-code download: serves the sliced result when it matches the current
   model + settings, otherwise slices first (and downloads on completion).
   Behind the validity gate — an invalid mesh goes through prtSliceGo's
   Heal/Override/Cancel modal instead of slicing silently. */
function prtGcodeDownload(){ var v=prtValidity();
  if(!modelLoaded()){ toast('No model loaded — upload a model before downloading G-code.'); return; }
  var mc=prtMachine();
  if(mc.process!=='FDM'){ toast('G-code export needs an FDM profile — '+mc.name+' is '+mc.process+', and resin/MSLA slicing is not built in this version.'); return; }
  if(v&&!v.valid&&!v.overridden){ prtSliceGo(); return; }
  var key=prtSliceKey();
  if(PRT_SLICE.result&&PRT_SLICE.result.key===key){ var r=PRT_SLICE.result;
    download('PJ-2214-'+prtFileStem()+'-'+mc.id+'.gcode', r.gcode, 'text/plain');
    logEvent('AssetRevisionCreated','Print: G-code downloaded — '+r.parsed.layerCount+' layers, '+fmt(r.est.grams,0)+' g, '+mc.name+', model Rev '+proj().rev);
    return; }
  if(PRT_SLICE.busy){ toast('Slicing in progress — the G-code will download when it finishes.'); PRT_SLICE.autoDownload=true; return; }
  toast('Slicing first — the G-code downloads when the slice finishes.');
  prtSliceStart({autoDownload:true}); }
/* Job package (gap-1 criterion 6): G-code + profile + material +
   revision in one file, and the same record filed in Vault with the
   G-code hash for traceability. Vault holds the record; the package file
   itself is the download (a 2.5 MB G-code cannot live in localStorage). */
function prtSlicePackageDownload(){ var r=PRT_SLICE.result; if(!r){ toast('Slice first — there is no sliced job package yet.'); return; }
  var E=prtEstimate();
  var pkg={job:'PJ-2214', package:'PF3DPrint sliced job', created:new Date().toISOString(),
    model:{name:r.modelName, revision:proj().rev, checksum:S.model?S.model.checksum:null, editRev:S.model?S.model.editRev:0},
    machine:{id:r.machineId, name:r.machine, process:r.process},
    material:{name:r.material, batch:prtBatchFor(E)},
    profile:{layer:PRT.layer, infill:PRT.infill, effectiveInfill:E.effInfill==null?null:Number(fmt(E.effInfill,1)), walls:PRT.walls, effectiveWalls:E.effWalls==null?null:Number(fmt(E.effWalls,1)), pattern:PRT.pattern, speed:PRT.speed, support:PRT.support, adhesion:PRT.adhesion, orientation:PRT.orient},
    paintedZones:PRT.zones.map(function(z){return {name:z.name, infillPct:z.pct, walls:z.walls==null?PRT.walls:z.walls};}),
    slice:{engine:'cura-wasm@1.5.2 (CuraEngine 4.6.1-era)', layers:r.parsed.layerCount, maxZmm:r.parsed.maxZ, gcodeLines:r.parsed.lines, gcodeBytes:r.gcodeBytes, gcodeHash:r.hash, printTimeSecs:r.metadata.printTime, filamentMm3:r.metadata.filamentUsage, sliceMs:r.ms},
    estimates:{gramsPerPart:Math.round(r.est.grams), usedCm3PerPart:Number(fmt(r.est.usedCm3,1)), machineMinsPerPart:Number(fmt(r.est.machineMins,1)), unitCostGBP:Number(fmt(r.est.unit,2))},
    gcode:r.gcode};
  download('print-job-PJ-2214-sliced.json', JSON.stringify(pkg,null,2), 'application/json');
  logEvent('AssetRevisionCreated','Print: sliced job package downloaded for PJ-2214 (G-code + profile + material + Rev '+proj().rev+')'); }
function prtSliceSaveToVault(){ var r=PRT_SLICE.result; if(!r){ toast('Slice first — there is no sliced job to file in Vault.'); return; }
  var name=(S.model? S.model.name.replace(/\.[^.]+$/,'') : proj().name)+' — sliced print job PJ-2214';
  var note='Sliced G-code · '+r.machine+' ('+r.process+') · '+r.material+' · model Rev '+proj().rev+' · '+r.parsed.layerCount+' layers · '+fmt(r.est.grams,0)+' g · '+fmtDur(r.est.machineMins)+' (toolpath) · G-code '+r.gcodeBytes.toLocaleString()+' B · hash '+r.hash+' · engine cura-wasm@1.5.2';
  var res=vaultRegisterAsset(name, 'PF3DPrint sliced job', {note:note, st:'Released', fileSum:r.hash});
  logEvent('AssetRevisionCreated','Print: sliced job filed in Vault — '+name+' ('+(res.created?'new asset':'new revision')+', G-code hash '+r.hash+')');
  toast('Filed in Vault — '+(res.created?'new asset':'new revision')+' '+name+'. The job package download carries the G-code file itself.');
  prtSlicePackageDownload(); }
function prtSliceScrub(v){ var r=PRT_SLICE.result; if(!r) return;
  PRT_SLICE.viewLayer=Math.max(0,Math.min(r.parsed.layerCount-1, Number(v)||0));
  PRT.layerView=Math.round((PRT_SLICE.viewLayer+1)/r.parsed.layerCount*100);
  render(); }
/* Layer preview: top view of the toolpath on the current layer, parsed
   from the same G-code text the download serves — so the preview count
   cannot drift from the G-code layer count. */
function prtSliceDrawLayer(){ var c=document.getElementById('prtLayerCv'); if(!c) return; var x2=c.getContext('2d'); var r=PRT_SLICE.result;
  x2.clearRect(0,0,c.width,c.height); x2.fillStyle='#f2f3f5'; x2.fillRect(0,0,c.width,c.height);
  if(!r) return;
  var layer=r.parsed.layers[Math.min(PRT_SLICE.viewLayer, r.parsed.layers.length-1)];
  var mc=prtMachine(), W=mc.vol[0], H=mc.vol[1];
  var sc=Math.min((c.width-20)/W, (c.height-20)/H);
  var ox=(c.width-W*sc)/2, oy=(c.height-H*sc)/2;
  function X(v){ return ox+v*sc; } function Y(v){ return oy+(H-v)*sc; }
  x2.strokeStyle='#2c2f34'; x2.lineWidth=1; x2.strokeRect(X(0),Y(H),W*sc,H*sc);
  var cols={1:'#ff7a1a',2:'#8a5a00',3:'#1e7a44',4:'#1f5fa8',5:'#68707a',6:'#b3261e',7:'#6d28a8',0:'#55595f'};
  var byType={};
  for(var i=0;i<layer.segs.length;i+=5){ var t=layer.segs[i+4]; (byType[t]=byType[t]||[]).push(i); }
  for(var t2 in byType){ x2.strokeStyle=cols[t2]||'#888'; x2.lineWidth=(t2==='1'?1.8:1.2); x2.beginPath();
    var idx=byType[t2]; for(var j=0;j<idx.length;j++){ var k=idx[j]; x2.moveTo(X(layer.segs[k]),Y(layer.segs[k+1])); x2.lineTo(X(layer.segs[k+2]),Y(layer.segs[k+3])); } x2.stroke(); }
  x2.fillStyle='#454b53'; x2.font='11px sans-serif';
  x2.fillText('Layer '+(layer.n+1)+' of '+r.parsed.layerCount+' · Z '+fmt(layer.z,2)+' mm · '+(layer.segs.length/5)+' extrusion moves', 10, 16); }
function prtSliceResultHTML(){ var r=PRT_SLICE.result; if(!r) return '';
  var E=r.est, stale=(r.key!==prtSliceKey());
  var h='<div class="card" style="margin-top:12px"><h3>Sliced result — from the toolpath</h3>'
   +'<dl class="kv"><dt>Engine</dt><dd style="font-family:var(--sans)">cura-wasm@1.5.2 · CuraEngine 4.6.1-era · '+esc(r.machine)+(r.belt?' · belt printer (Z treated as 1000 mm)':'')+'</dd>'
   +'<dt>Layers</dt><dd>'+r.parsed.layerCount+' @ '+PRT.layer+' mm · max Z '+fmt(r.parsed.maxZ,1)+' mm · '+r.parsed.lines.toLocaleString()+' G-code lines</dd>'
   +'<dt>Print time (engine)</dt><dd>'+fmtDur(E.machineMins)+' ('+r.metadata.printTime.toLocaleString()+' s)</dd>'
   +'<dt>Filament (engine)</dt><dd>'+fmt(r.metadata.filamentUsage,0)+' mm³ · '+fmt(E.grams,0)+' g '+esc(r.material)+'</dd>'
   +'<dt>Cost / part (toolpath)</dt><dd>£'+fmt(E.unit,2)+' · batch × '+PRT.qty+' £'+fmt(E.batchTotal,2)+'</dd>'
   +'<dt>G-code</dt><dd style="font-family:var(--sans)">'+r.gcodeBytes.toLocaleString()+' B · hash '+r.hash+' · sliced in '+(r.ms/1000).toFixed(1)+' s</dd></dl>'
   +(stale? '<p class="small warn" style="margin-top:8px">Settings or the model changed since this slice — these figures are stale. Re-slice to refresh them.</p>' : '<p class="small mut" style="margin-top:8px">The estimate panel, risks and strength figures now read this sliced result (same key: model Rev '+proj().rev+' + current settings).</p>')
   +'<div class="row" style="margin-top:10px"><button class="primary" onclick="prtGcodeDownload()">Download G-code</button><button onclick="prtSlicePackageDownload()">Download job package (JSON)</button><button onclick="prtSliceSaveToVault()">Save job package to Vault</button><button onclick="prtSliceStart({force:true})">Re-slice</button></div></div>';
  return h; }
/* ================= Print validity gate (gap 1 + gap 7) =================
   The slicing gate calls the Mesh engine's STRICT validity verdict
   (meshValidity): boundary = 0 AND non-manifold = 0 AND degenerate = 0
   AND inconsistent-winding = 0. S.model.closed only means "no boundary
   edges" — the bracket soup it calls watertight has 48 non-manifold edges
   and 2 degenerate triangles, so it is kept here ONLY as a fallback note
   when the engine verdict is unavailable. Never slice a mesh the engine
   flags invalid without a warning and an explicit user override. */
function prtValidity(){ var m=S.model; if(!m||!m.tris) return null;
  var key=(m.checksum||'model')+'-e'+(m.editRev||0)+'-'+m.nTris;
  if(PRT._validityKey===key && PRT._validity) return PRT._validity;
  PRT.validityOverride=false; /* a new model revision clears any override */
  var v;
  if(typeof MESH_ENGINE!=='undefined' && MESH_ENGINE.meshValidity) v=MESH_ENGINE.meshValidity(m.tris);
  else v={valid:false, reason:'mesh engine not loaded', engine:false, reasons:['mesh engine not loaded']};
  if(!v.engine){ v.fallbackClosed=m.closed; v.fallbackNote='Engine verdict unavailable — legacy closed flag only (boundary edges).'; }
  v.overridden=!!PRT.validityOverride;
  PRT._validityKey=key; PRT._validity=v; return v; }
function prtValiditySummary(v){ if(!v) return 'No model loaded.';
  if(v.engine) return v.valid? 'Watertight — strict Mesh engine verdict' : 'INVALID — '+v.reasons.join('; ');
  return 'Engine verdict unavailable ('+(v.reason||'')+') — legacy closed flag: '+(v.fallbackClosed?'Yes':'No')+' (boundary edges only)'; }
function prtValidityCard(){ var v=prtValidity(); if(!v) return '';
  var h='<div class="card" style="margin-bottom:12px"><h3>Mesh validity — slicing gate</h3><p class="small">'+esc(prtValiditySummary(v))+'</p>';
  if(v.valid) h+='<p class="small mut">The Mesh engine validates this model watertight (no boundary, non-manifold, inconsistent-winding or degenerate defects). Slicing may proceed.</p>';
  else if(v.engine) h+='<p class="small mut">The Mesh engine flags this model invalid. Slicing an invalid mesh is refused unless you override explicitly — heal it in PFMesh first (Heal mesh repairs holes, winding, duplicates and degenerate faces).</p><div class="row" style="margin-top:8px"><button onclick="openApp(\'mesh\')">Open PFMesh to heal</button><button onclick="prtValidityOverride()">Slice anyway — I accept the risk</button></div>';
  else h+='<p class="small mut">'+esc(v.fallbackNote||'')+'</p>';
  if(v.overridden && !v.valid) h+='<p class="small warn" style="margin-top:8px">Override active — you chose to slice despite the invalid verdict. The override clears when a new model revision is loaded.</p><button class="small" onclick="PRT.validityOverride=false;PRT._validity=null;render()">Clear override</button>';
  return h+'</div>'; }
function prtValidityOverride(){ PRT.validityOverride=true; if(PRT._validity) PRT._validity.overridden=true;
  logEvent('TaskStatusChanged','Print: validity override — user chose to slice despite an invalid Mesh engine verdict ('+(PRT._validity? PRT._validity.reasons.join('; ') : '')+')');
  toast('Override recorded — slicing will proceed despite the invalid mesh verdict. The override is logged.');
  render(); }
/* Slice entry point with the gate: valid (or overridden) models proceed
   exactly as before; invalid models get the warning modal instead of a
   silent slice. */
function prtSliceGo(){ var v=prtValidity();
  if(!v || v.valid || v.overridden){ var mc=prtMachine();
    if(mc.process!=='FDM'){ modal('<h2>Slicing is FDM-only in this version</h2><p>The slicing engine (CuraEngine 4.6.1-era) produces FDM G-code only. '+esc(mc.name)+' is a '+esc(mc.process)+' profile, and resin/MSLA slice output needs a separate solution — it is not built yet, so Print will not fake it.</p><p class="small mut">Pick an FDM profile (a database printer or a PF3D validated FDM profile) to slice this model.</p><div class="row" style="margin-top:10px"><button class="primary" onclick="closeModal();prtSetMachine(\'corexy220\')">Switch to CoreXY 220 (FDM)</button><button onclick="closeModal()">Cancel</button></div>'); return; }
    prtSliceStart({}); return; }
  modal('<h2>Mesh validity — slicing refused</h2><p>The Mesh engine flags this model invalid:</p><p class="small"><b>'+esc(v.reasons.join('; '))+'</b></p><p class="small mut">Slicing an invalid mesh produces wrong toolpaths. Heal it in PFMesh first, or override explicitly — the override is logged against the job.</p><div class="row" style="margin-top:10px"><button class="primary" onclick="closeModal();openApp(\'mesh\')">Open PFMesh to heal</button><button onclick="closeModal();prtValidityOverride();prtSliceGo()">Slice anyway — I accept the risk</button><button onclick="closeModal()">Cancel</button></div>'); }
/* ================= Print priorities: orientation, risk, strength, farm, traceability =================
   (1) Intelligent orientation — candidates scored on the brief §4 weighted
   objectives (support volume, build time/height, bed contact, surface quality,
   strength direction), trade-offs shown, user decides.
   (2) Failure prediction — heuristic risk model over geometry + settings +
   material; every risk carries its evidence and a one-click mitigation.
   (4) Strength & printability — build-direction anisotropy and indicative
   strength from validated material data; never a certified prediction. */
var prtOrientCache={key:''};
function prtOrientMeasure(rx,ry){ var m=S.model, t=m.tris, n=t.length;
  var cx=(m.mn[0]+m.mx[0])/2, cy=(m.mn[1]+m.mx[1])/2, cz=(m.mn[2]+m.mx[2])/2;
  var sx=Math.sin(rx), cxr=Math.cos(rx), sy=Math.sin(ry), cyr=Math.cos(ry);
  var r=new Float32Array(n), minZ=1e18, maxZ=-1e18;
  for(var i=0;i<n;i+=3){ var x=t[i]-cx, y=t[i+1]-cy, z=t[i+2]-cz;
    var y1=y*cxr-z*sx, z1=y*sx+z*cxr; var x2=x*cyr+z1*sy, z2=-x*sy+z1*cyr;
    r[i]=x2; r[i+1]=y1; r[i+2]=z2; if(z2<minZ)minZ=z2; if(z2>maxZ)maxZ=z2; }
  var over=0, contact=0;
  for(var j=0;j<n;j+=9){ var ax=r[j],ay=r[j+1],az=r[j+2],bx=r[j+3],by=r[j+4],bz=r[j+5],qx=r[j+6],qy=r[j+7],qz=r[j+8];
    var ux=bx-ax,uy=by-ay,uz=bz-az, vx=qx-ax,vy=qy-ay,vz=qz-az;
    var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; var len=Math.sqrt(nx*nx+ny*ny+nz*nz); if(len<1e-12) continue; var area=len/2; var nzn=nz/len;
    if(nzn<-0.7071){ over+=area; if(nzn<-0.9 && Math.max(az,bz,qz)<=minZ+0.05) contact+=area; } }
  return {h:maxZ-minZ, overhang:over, contact:contact}; }
function prtOrientData(){ var m=S.model; if(!m||!m.tris||!m.dims) return [];
  var key=(m.checksum||'')+'-e'+(m.editRev||0); if(prtOrientCache.key===key&&prtOrientCache.rows) return prtOrientCache.rows;
  var defs=[{id:'Flat (as designed)', rx:0, ry:0, surf:92, str:88, note:'As loaded — layers parallel to the base plane of the file'},
    {id:'On edge (X)', rx:Math.PI/2, ry:0, surf:64, str:72, note:'Stood on its X edge — the Y dimension becomes the height'},
    {id:'On edge (Y)', rx:0, ry:Math.PI/2, surf:58, str:66, note:'Stood on its Y edge — the X dimension becomes the height'},
    {id:'Flipped (top down)', rx:Math.PI, ry:0, surf:60, str:62, note:'Flipped — the top face of the file becomes the bed face'},
    {id:'Angled 45° (X)', rx:Math.PI/4, ry:0, surf:70, str:60, note:'Tilted 45° about X — self-supporting angles, small bed contact'}];
  var rows=defs.map(function(d){ var ms=prtOrientMeasure(d.rx,d.ry); return {id:d.id, h:Math.round(ms.h*10)/10, contact:Math.round(ms.contact), overhang:Math.round(ms.overhang), sup:Math.round(ms.overhang*0.0035*100)/100, surf:d.surf, str:d.str, note:d.note}; });
  var maxSup=Math.max.apply(null,rows.map(function(r){return r.sup;}))||1, maxH=Math.max.apply(null,rows.map(function(r){return r.h;}))||1, maxC=Math.max.apply(null,rows.map(function(r){return r.contact;}))||1;
  rows.forEach(function(r){ r.sSup=100-(r.sup/maxSup)*85; r.sTime=100-(r.h/maxH)*80; r.sAdh=Math.min(100, r.contact/maxC*100);
    r.total=Math.round(0.30*r.sSup+0.25*r.sTime+0.25*r.sAdh+0.20*r.surf); });
  prtOrientCache={key:key, rows:rows}; return rows; }
function prtBestOrient(){ var rows=prtOrientData(); if(!rows.length) return {id:'—', total:0}; var b=rows[0]; rows.forEach(function(r){ if(r.total>b.total) b=r; }); return b; }
function prtOrientApply(id){ PRT.orient=id; logEvent('GeometryUpdated','Print: intelligent orientation applied — '+id); toast('Orientation set to '+id+' — estimate and risks updated.'); render(); }
function prtRisks(){ var mc=prtMachine(), pm=matById(proj().material), E=prtEstimate();
  var od=prtOrientData().filter(function(r){return r.id===PRT.orient;})[0]||prtOrientData()[0];
  var risks=[];
  var warpBase={'pla':12,'petg':22,'abs':58,'asa':52,'pc':48,'pa6':55,'tpU':8,'placf':18,'petcf':30}[pm.id]; if(warpBase==null) warpBase=20;
  var warp=warpBase; if(mc.id==='enclosed300') warp*=0.55; if(PRT.adhesion==='Raft') warp*=0.6; else if(PRT.adhesion==='Brim') warp*=0.8;
  risks.push({name:'Warping / corner lift', pct:Math.round(Math.min(92,warp)), ev:pm.name+' shrinkage behaviour'+(mc.id==='enclosed300'?' · heated chamber mitigates':' · open frame — no chamber mitigation')+' · adhesion: '+PRT.adhesion, fix: PRT.adhesion!=='Brim'&&PRT.adhesion!=='Raft'? '<button class="small" onclick="PRT.adhesion=\'Brim\';logEvent(\'TaskStatusChanged\',\'Print: mitigation applied — brim adhesion\');render()">Apply brim</button>':'<span class="small ok">Mitigated by adhesion choice</span>'});
  var adh=Math.max(4, Math.round(88-od.contact/8900*80)); if(PRT.adhesion==='Raft') adh=Math.round(adh*0.35); else if(PRT.adhesion==='Brim') adh=Math.round(adh*0.6);
  risks.push({name:'Bed adhesion failure', pct:adh, ev:'Bed contact ≈ '+od.contact.toLocaleString()+' mm² in this orientation · adhesion: '+PRT.adhesion, fix: od.id!==prtBestOrient().id? '<button class="small" onclick="prtOrientApply(\''+prtBestOrient().id+'\')">Use recommended orientation</button>':'<span class="small ok">Best-contact orientation selected</span>'});
  var ov= Math.round(Math.min(94, od.overhang/5100*88)); if(PRT.support==='None') ov=Math.min(96,ov+18); else if(PRT.support==='Tree') ov=Math.round(ov*0.8);
  risks.push({name:'Overhang collapse', pct:ov, ev:'Unsupported overhang ≈ '+od.overhang.toLocaleString()+' mm² · supports: '+PRT.support, fix: PRT.support==='None'? '<button class="small" onclick="PRT.support=\'Tree\';logEvent(\'TaskStatusChanged\',\'Print: mitigation applied — tree supports\');render()">Enable tree supports</button>':'<span class="small ok">Supports enabled ('+PRT.support+')</span>'});
  var str2={'petg':46,'tpU':52,'pa6':34}[pm.id]||14;
  risks.push({name:'Stringing / oozing', pct:str2, ev:pm.name+' at '+pm.melt+' °C nozzle — stringing-prone materials need retraction tuning on this profile', fix:'<span class="small mut">Tune in profile testing (Manufacture quotes include a test coupon)</span>'});
  var dela= Math.round(18 + (PRT.walls<=2?22:0) + ((E.effWalls||PRT.walls)<2.5?14:0) + (pm.id==='pa6'||pm.id==='pc'?16:0));
  risks.push({name:'Layer delamination', pct:Math.min(90,dela), ev:'Cross-layer bond is the weak axis (≈55% of in-plane strength, stated assumption) · walls '+(E.effWalls?fmt(E.effWalls,1):PRT.walls)+' effective · painted zones included', fix: (E.effWalls||PRT.walls)<4? '<button class="small" onclick="setStep(\'print\',\'infill\')">Thicken walls by painting</button>':'<span class="small ok">Wall count healthy</span>'});
  var slen= Math.round(Math.min(90, (od.h/Math.max(60,Math.sqrt(od.contact)))*38));
  risks.push({name:'Tall / slender instability', pct:slen, ev:'Build height '+od.h+' mm on ≈ '+od.contact.toLocaleString()+' mm² contact', fix: slen>45? '<button class="small" onclick="prtOrientApply(\'Flat (as designed)\')">Lay flat</button>':'<span class="small ok">Stable stance</span>'});
  if(pm.id==='placf'||pm.id==='petcf') risks.push({name:'Nozzle wear / clog (abrasive fill)', pct:44, ev:pm.name+' is carbon-filled and abrasive — the validated profile assumes a hardened nozzle', fix:'<span class="small mut">Confirm hardened nozzle fitted before release</span>'});
  risks.sort(function(a,b){return b.pct-a.pct;});
  var overall=Math.round(risks.reduce(function(a,r){return a+r.pct;},0)/risks.length*0.6 + risks[0].pct*0.4);
  return {risks:risks, overall:overall, grade: overall>=55?'High': overall>=32?'Moderate':'Low'}; }
function prtStrength(){ var pm=matById(proj().material), E=prtEstimate();
  var rows=prtOrientData(); var od=rows.filter(function(r){return r.id===PRT.orient;})[0]||rows[0]||null;
  var infF=0.45+((E.effInfill==null?PRT.infill:E.effInfill)/100)*0.55, wallF=Math.min(1.15, 0.7+((E.effWalls==null?PRT.walls:E.effWalls))*0.11);
  var inPlane=Math.round(pm.tensile*infF*wallF*((od?od.str:88)/88));
  var cross=Math.round(inPlane*0.55);
  var m=S.model, checks=[];
  if(m&&m.dims){ var mc=prtMachine();
    var thinWalls=Math.min.apply(null, PRT.zones.map(function(z){return z.walls==null?PRT.walls:z.walls;}).concat([PRT.walls]))*0.45;
    var fit=prtVolFits(mc.vol,[m.dims[0],m.dims[1],(E.partH||m.dims[2])])?'Pass':'Fail';
    var ovShare=od? od.overhang/Math.max(1,m.area) : 0;
    checks=[
     ['Wall thickness vs nozzle', (PRT.walls*0.45>=0.9?'Pass':'Warning'), 'Thinnest painted wall '+thinWalls.toFixed(2)+' mm against a 0.4 mm nozzle — below two line widths, walls print as a single bead'],
     ['Build-volume fit', fit, 'Model footprint '+fmt(m.dims[0],1)+' × '+fmt(m.dims[1],1)+' mm, height '+fmt(E.partH||m.dims[2],1)+' mm in this orientation, against the '+mc.name+' volume'],
     ['Overhang share', (ovShare<0.25?'Pass':'Warning'), 'Downward-facing area beyond 45° is '+fmt(ovShare*100,0)+'% of the loaded model\'s surface in this orientation — supports: '+PRT.support],
     ['Height vs footprint', ((E.partH||m.dims[2])<=Math.min(m.dims[0],m.dims[1])*1.5?'Pass':'Warning'), 'Build height '+fmt(E.partH||m.dims[2],1)+' mm on a '+fmt(m.dims[0],1)+' × '+fmt(m.dims[1],1)+' mm footprint — tall, narrow prints are the instability risk']];
  }
  return {inPlane:inPlane, cross:cross, checks:checks, od:od||{str:0,note:'No model loaded'}, pm:pm}; }
/* (3) Printer farm — registered fleet with live-reported status (last report
   held in session; assigning a job here is the coordination act, the job
   itself is prepared and released in Print). */
var PRT_FLEET=[
 {name:'CoreXY 220 — in-house', process:'FDM', status:'Printing', job:'Enclosure lid × 4', prog:62, mat:'PETG · spool SPL-PETG-2211'},
 {name:'Enclosed FDM 300 — in-house', process:'FDM', status:'Idle', job:'—', prog:0, mat:'PET-CF · spool SPL-PCF-1180'},
 {name:'MSLA Resin 218 — in-house', process:'MSLA', status:'Printing', job:'Connector shells × 6', prog:31, mat:'Standard resin · vat RSN-405-093'},
 {name:'SLS PA12 — bureau profile', process:'SLS', status:'Queued', job:'Drone arm set — 2 builds', prog:0, mat:'PA12 · powder PWD-SLS-552'},
 {name:'DMLS Metal — bureau profile', process:'DMLS', status:'Offline', job:'—', prog:0, mat:'—'}];
function prtAssign(i){ if(!modelLoaded()){ toast('No model loaded — upload a model before assigning the job.'); return; } var f=prtFleetRows()[i]; if(!f) return; f.status='Queued'; f.job='PJ-2214 — '+proj().name+' × '+PRT.qty; f.prog=0; logEvent('TaskStatusChanged','Print farm: PJ-2214 assigned to '+f.name); toast('PJ-2214 queued on '+f.name+'.'); render(); }
/* (5) History & traceability — every release writes a record here and an
   asset into PFVault, chained to model revision, machine profile and the
   material batch/spool actually loaded. */
var PRT_SPOOLS=[
 {id:'SPL-PETG-2211', mat:'PETG', batch:'Forge batch 2211', left:640, sup:'3D Print Forge'},
 {id:'SPL-PCF-1180', mat:'PET-CF', batch:'Forge batch 1180', left:385, sup:'3D Print Forge'},
 {id:'SPL-PLACF-087', mat:'PLA-CF', batch:'Forge batch 087', left:210, sup:'3D Print Forge'},
 {id:'RSN-405-093', mat:'Standard resin 405 nm', batch:'Vat 093', left:900, sup:'—'}];
function prtHistorySeed(){ if(S.printHistory) return; S.printHistory=[
 {id:'PJ-2198', when:'1 Dec 2026 14:22', part:'Mounting plate', rev:'B', machine:'CoreXY 220 — in-house', process:'FDM', mat:'PETG', batch:'SPL-PETG-2211', grams:1104, outcome:'Completed', settings:'20% · 3 walls · no painted zones'},
 {id:'PJ-2201', when:'1 Dec 2026 17:05', part:'Enclosure — Apex Telemetry', rev:'A', machine:'Enclosed FDM 300 — in-house', process:'FDM', mat:'ASA', batch:'SPL-ASA-340', grams:486, outcome:'Completed', settings:'25% · 4 walls · no painted zones'},
 {id:'PJ-2207', when:'2 Dec 2026 09:12', part:'Mounting plate', rev:'C', machine:'CoreXY 220 — in-house', process:'FDM', mat:'PETG', batch:'SPL-PETG-2211', grams:88, outcome:'Failed — adhesion (recorded)', settings:'20% · 3 walls · skirt adhesion'},
 {id:'PJ-2210', when:'2 Dec 2026 11:40', part:'Drone Arm Set', rev:'B', machine:'SLS PA12 — bureau profile', process:'SLS', mat:'PA12 powder', batch:'PWD-SLS-552', grams:1320, outcome:'Completed', settings:'Powder build · 36 parts/build'}]; }
function prtBatchFor(E){ for(var i=0;i<PRT_SPOOLS.length;i++){ if(E.matLabel.indexOf(PRT_SPOOLS[i].mat)===0) return PRT_SPOOLS[i].id; } return '—'; }
function prtTraceDownload(){ prtHistorySeed(); var E=prtEstimate();
  download('traceability-PJ-2214.json', JSON.stringify({job:'PJ-2214', project:proj().name, projectId:proj().id, modelRevision:proj().rev, machine:E.mc.name, machineProfile:E.mc.validated||'Database profile — specs from '+(E.mc.row? E.mc.row.brand : 'the printer database'), process:E.mc.process, material:E.matLabel, materialBatch:prtBatchFor(E), profile:{layer:PRT.layer, infill:PRT.infill, effectiveInfill:E.effInfill==null?null:Number(fmt(E.effInfill,1)), walls:PRT.walls, effectiveWalls:E.effWalls==null?null:Number(fmt(E.effWalls,1)), pattern:PRT.pattern, speed:PRT.speed, support:PRT.support, adhesion:PRT.adhesion, orientation:PRT.orient}, paintedZones:PRT.zones.map(function(z){return {name:z.name, infillPct:z.pct, walls:z.walls};}), estimates:{gramsPerPart:Math.round(E.grams), unitCostGBP:Number(fmt(E.unit,2))}, history:S.printHistory},null,2),'application/json');
  logEvent('AssetRevisionCreated','Print: traceability record downloaded for PJ-2214 (model rev → machine profile → material batch)'); }
/* Cura-style settings panel for the Prepare stage: printer/material/profile
   context at the top, categorised settings with search, and the Slice action
   with its time/material readout at the bottom — the Cura arrangement. */
function prtFilterSettings(q){ q=(q||'').toLowerCase(); document.querySelectorAll('.cura-cat').forEach(function(el){ el.style.display=(!q||(el.getAttribute('data-cat')||'').indexOf(q)>=0)?'':'none'; }); }
function prtCuraPanel(E){ var pm=matById(proj().material);
  function cat(name, label, body){ return '<div class="cura-cat" data-cat="'+name+'"><h3>'+label+'</h3>'+body+'</div>'; }
  function sel(id, opts, cur, onchange){ return '<select onchange="'+onchange+'">'+opts.map(function(o){ return '<option value="'+o+'"'+(o===cur?' selected':'')+'>'+o+'</option>'; }).join('')+'</select>'; }
  var h='<div class="row" style="margin-bottom:4px"><span class="chip">'+prtMachine().name+'</span><span class="chip">'+pm.name+'</span></div>'
  +'<input type="search" placeholder="Search settings…" aria-label="Search print settings" style="width:100%;margin-bottom:6px" oninput="prtFilterSettings(this.value)">'
  + cat('quality layer height resolution','Quality','<div class="field"><label>Layer height (mm)</label><select onchange="PRT.layer=Number(this.value);render()"><option value="0.12"'+(PRT.layer===0.12?' selected':'')+'>0.12 — fine</option><option value="0.2"'+(PRT.layer===0.2?' selected':'')+'>0.20 — standard</option><option value="0.28"'+(PRT.layer===0.28?' selected':'')+'>0.28 — draft</option></select></div>')
  + cat('shell walls wall thickness perimeters','Shell','<div class="field"><label>Wall count — <b class="mono" style="color:var(--ink)">'+PRT.walls+'</b> ('+fmt(PRT.walls*0.45,2)+' mm)</label><input type="range" min="1" max="8" step="1" value="'+PRT.walls+'" oninput="PRT.walls=Number(this.value);render()"></div><p class="small mut">Per-region wall thickness is painted on the Paint infill stage.</p>')
  + cat('infill density pattern gyroid lightning','Infill','<div class="field"><label>Infill density — <b class="mono" style="color:var(--ink)">'+PRT.infill+'%</b>'+(PRT.zones.length?' · effective '+fmt(E.effInfill||PRT.infill,0)+'% with painted zones':'')+'</label><input type="range" min="0" max="100" step="5" value="'+PRT.infill+'" oninput="PRT.infill=Number(this.value);render()"></div><div class="field"><label>Pattern</label>'+sel('pattern',['Gyroid','Grid','Triangles','Lightning','Concentric'],PRT.pattern,'PRT.pattern=this.value;render()')+'</div>'+(PRT.zones.length?'<button class="small" onclick="setStep(\'print\',\'infill\')">Edit painted zones ('+PRT.zones.length+')</button>':'<button class="small" onclick="setStep(\'print\',\'infill\')">Paint local infill & walls</button>'))
  + cat('material temperature nozzle bed','Material','<dl class="kv"><dt>Material</dt><dd style="font-family:var(--sans)">'+pm.name+'</dd><dt>Nozzle</dt><dd>'+(pm.melt||'—')+' °C (from library)</dd><dt>Bed</dt><dd>60 °C</dd><dt>Flow</dt><dd>100%</dd></dl><p class="small mut">Temperatures come from PF3DMaterials — change the assignment there, not per slice.</p>')
  + cat('speed print speed travel','Speed','<div class="field"><label>Print speed — <b class="mono" style="color:var(--ink)">'+PRT.speed+' mm/s</b>'+(prtMachine().db&&prtMachine().row.speedMax? ' · manufacturer max '+prtMachine().row.speedMax+' mm/s (toolhead max)':'')+'</label><input type="range" min="20" max="'+(prtMachine().db&&prtMachine().row.speedMax? Math.max(100,prtMachine().row.speedMax):100)+'" step="5" value="'+PRT.speed+'" oninput="PRT.speed=Number(this.value);render()"></div><p class="small mut">Your speed drives the time estimate. A database profile\u2019s manufacturer max is a toolhead maximum, not a sustained print speed, and is never fed into the estimate as one.</p>')
  + cat('support supports tree organic','Support','<div class="field"><label>Support type</label>'+sel('support',['None','Standard','Tree'],PRT.support,'PRT.support=this.value;logEvent(\'TaskStatusChanged\',\'Print: support type — \'+this.value);render()')+'</div><p class="small mut">Paint-on support blockers/enforcers (brief §3) ride with the painted-zones stage in the full build.</p>')
  + cat('adhesion brim raft skirt build plate','Build plate adhesion','<div class="field"><label>Adhesion type</label>'+sel('adhesion',['Skirt','Brim','Raft','None'],PRT.adhesion,'PRT.adhesion=this.value;render()')+'</div>')
  +'<button class="primary" style="width:100%;margin-top:10px" onclick="prtSliceGo()"'+(modelLoaded()?'':' disabled')+'>Slice — '+fmt(E.grams,0)+' g · '+fmtDur(E.machineMins/E.perBuild)+' · £'+fmt(E.unit,2)+'</button>';
  return h; }
VP_BUILD.print=function(vp){ var mc=prtMachine();
  if(S.model&&S.model.tris&&S.model.tris.length) vp.scene.add(modelGroup(0x8a6d3f));
  var plate=new THREE.Mesh(new THREE.BoxGeometry(mc.vol[0],mc.vol[1],2), matStd(0x2c2f34,.8,.1)); plate.rotation.x=Math.PI/2; plate.position.z=-2; vp.scene.add(plate);
  if((mc.process==='FDM'||mc.process==='MSLA'||mc.process==='DMLS') && S.model&&S.model.dims){ var sc=120/Math.max(S.model.dims[0],S.model.dims[1],S.model.dims[2]); var lh=new THREE.Mesh(new THREE.PlaneGeometry(mc.vol[0]+10,mc.vol[1]+10), new THREE.MeshBasicMaterial({color:0xff7a1a,transparent:true,opacity:.20,side:THREE.DoubleSide}));
    lh.position.z=(S.model.dims[2]*sc*PRT.layerView/100); vp.scene.add(lh); } };
/* ---------- My printers section (Print main stage, Paul 6 Dec 2026) ----------
   Replaces the "Machine profile" card (removed — Paul: "Not needed, just a
   collapsible menu where you can add your printers then as they are added,
   they appear below in their own collapsible menu"). The section is:
   - a collapsible "Add a printer" menu using the existing jump menus
     (Technology -> Manufacturer -> Model -> Variant; PRT_JUMP state is
     shared with the Printers stage);
   - one collapsible menu per installed printer (collapsed by default),
     with dial-in settings persisted per printer in S.profile.printerTune.
     No send affordance anywhere in these menus (Paul, 6 Dec 2026: the
     send flow lives somewhere else, to be decided later — not here).
   There is no single-printer selector here (removed v5.15 — Paul, 6 Dec
   2026: the single-printer concept does not fit his model — the print
   popup sends to several checked printers, each with its own profile and
   dial-in settings). Slicing and the estimate use the first installed
   printer unless a printer was picked in the send popup, on the Printers
   stage ("Use this printer") or by the FDM fallback button — see
   prtMachine(). The chip on a printer's menu shows which one the slicing
   profile currently is.
   Installed printers come from the prtInstall store (prtInstalledMachines)
   — the same source as the Printers stage — so nothing is orphaned or
   duplicated. PRT_MACHINES stays in the code as slicing defaults.
   Dial-in values are stored per printer only — they are NOT yet fed into
   the CuraEngine slice or the estimate (that wiring is a follow-on).
   v5.18: an installed printer is a unit with its own iid and name
   (S.profile.printerUnits). Installing the same model twice makes two
   units ("Anycubic Kobra X #1", "Anycubic Kobra X #2" since v5.19), each renamed in its
   own menu and each with its own dial-in settings in printerTune. */
var PRT_MY_ADD=false;
var PRT_MY_OPEN={};
function prtMyAddToggle(){ PRT_MY_ADD=!PRT_MY_ADD; render(); }
function prtMyToggle(id){ if(PRT_MY_OPEN[id]) delete PRT_MY_OPEN[id]; else PRT_MY_OPEN[id]=true; render(); }
function prtTnField(id, label, field, val){ return '<div class="field"><label>'+label+'</label><input id="tn-'+id+'-'+field+'" type="text" inputmode="decimal" value="'+(val==null?'':esc(String(val)))+'" placeholder="Not set"></div>'; }
/* v5.18: id is a unit iid — dial-in settings live in printerTune keyed
   by the iid, so tuning one Kobra X never touches the other three. */
function prtSaveTune(id){ var p=prtProfile(); var unit=prtUnitByIid(id); if(!unit) return;
  var raw=prtRowRaw(unit.modelId); if(!raw) return;
  var t={};
  function numF(f, min){ var el=document.getElementById('tn-'+id+'-'+f); var v=el? String(el.value).trim() : ''; if(v==='') return; var n=Number(v); if(isNaN(n)) return; if(min!=null&&n<min) return; t[f]=n; }
  numF('offX'); numF('offY'); numF('offZ');
  numF('nozzleDia', 0.01); numF('flow', 0.01); numF('nozzleTemp', 0.01); numF('bedTemp', 0.01);
  numF('retract', 0); numF('printSpeed', 0.01);
  if(!p.printerTune||typeof p.printerTune!=='object') p.printerTune={};
  if(Object.keys(t).length) p.printerTune[id]=t; else delete p.printerTune[id];
  prtSaveProfile(); logEvent('TaskStatusChanged','Print: dial-in settings saved for '+unit.name);
  toast('Saved — dial-in settings for '+unit.name+' stored on your profile.'); render(); }
function prtTuneForm(mc){ var tune=(prtProfile().printerTune||{})[mc.id]||{};
  function val(f){ return tune[f]==null? '' : tune[f]; }
  var h='<div style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><div class="field"><label>Printer name — shown in My printers and in the Print popup</label><div class="row"><input id="nm-'+mc.id+'" type="text" value="'+esc(mc.name)+'" style="flex:1"><button class="small" onclick="prtRenameUnit(\''+mc.id+'\')">Rename</button></div><p class="tiny mut">Model: '+esc(mc.modelName)+' — the name is yours; the model never changes.</p></div>'
   +'<p class="small mut">Dial-in settings for this printer — stored on your profile, per printer. Offsets shift the print on the bed; the rest are your tuned values for this machine. Blank clears a value.</p><div class="row">'
   + prtTnField(mc.id,'X offset (mm)','offX', val('offX')) + prtTnField(mc.id,'Y offset (mm)','offY', val('offY')) + prtTnField(mc.id,'Z offset (mm)','offZ', val('offZ')) + '</div><div class="row">'
   + prtTnField(mc.id,'Nozzle diameter (mm)','nozzleDia', val('nozzleDia')) + prtTnField(mc.id,'Flow / extrusion multiplier','flow', val('flow')) + prtTnField(mc.id,'Nozzle temp (°C)','nozzleTemp', val('nozzleTemp')) + '</div><div class="row">'
   + prtTnField(mc.id,'Bed temp (°C)','bedTemp', val('bedTemp')) + prtTnField(mc.id,'Retraction distance (mm)','retract', val('retract')) + prtTnField(mc.id,'Print speed (mm/s)','printSpeed', val('printSpeed')) + '</div>'
   +'<div class="row"><button class="primary small" onclick="prtSaveTune(\''+mc.id+'\')">Save dial-in settings</button><button class="small" onclick="prtMyToggle(\''+mc.id+'\')">Close</button></div></div>';
  return h; }
function prtMyPrinterMenu(mc){ var open=!!PRT_MY_OPEN[mc.id], tune=(prtProfile().printerTune||{})[mc.id], isSlicing=prtMachine().id===mc.id;
  var tuned=tune&&Object.keys(tune).length>0;
  var h='<div class="card menucard" style="margin-top:10px"><div class="spread"><div><b>'+esc(mc.name)+'</b>'+(mc.name!==mc.modelName?' <span class="small mut">'+esc(mc.modelName)+'</span>':'')+' <span class="chip tech">'+prtTechChip(mc.row)+'</span>'+(isSlicing?' <span class="chip" style="border-color:var(--pap);color:var(--pap2)">Slicing profile</span>':'')+(tuned?' <span class="chip">Dial-in set</span>':'')+'<div class="small mut">'+esc(mc.modelName)+' · '+prtVolStr(mc.vol)+' · '+esc(prtKeySpec(mc.row))+'</div></div><span class="row" style="gap:6px"><button class="small primary" onclick="prtInstall(\''+mc.modelId+'\')">Add Another</button><button class="small" style="border-color:var(--pap);color:var(--pap2)" onclick="prtMyToggle(\''+mc.id+'\')">'+(open?'▾ Collapse':'▸ Dial-in settings')+'</button></span></div>'
   +(open? prtTuneForm(mc) : '')+'</div>';
  return h; }
function prtMyPrintersSection(mc, compat){ var mine=prtInstalledMachines();
  var addOpen=PRT_MY_ADD||mine.length===0;
  var h='<div class="card menucard" style="margin-bottom:12px"><div class="spread"><div><h3>My printers</h3><p class="small mut">Your installed printers — add one, then open it to name it and dial in its settings. Install the same model more than once and each physical printer gets its own name and settings. Slicing and the estimate use your first installed printer, or the printer you pick when you send a job.</p></div><span class="chip tech">'+(mc.db? prtTechChip(mc.row) : mc.process)+'</span></div>'
   +(compat?'<div class="note" style="margin-top:10px">'+compat+'</div>':'')
   +'<div style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><div class="spread"><div><b>Add a printer</b><p class="small mut">Pick the technology, then the manufacturer, then the model — the printer joins My printers below.</p></div><button class="small" onclick="prtMyAddToggle()">'+(addOpen?'▾ Collapse':'▸ Add a printer')+'</button></div>'
   +(addOpen? prtJumpHTML() : '')+'</div>'
   +(mine.length? mine.map(prtMyPrinterMenu).join('') : '<p class="small mut" style="margin-top:10px">No printers added yet — open “Add a printer” above and pick one from the database, or add your own on the Printers stage.</p>')
   +'<div class="row" style="margin-top:10px"><button class="small" onclick="S.step.print=\'printers\';render()">Manage printers</button></div></div>';
  return h; }
RENDER.print=function(app){
  var step=S.step.print, mc=prtMachine(), E=prtEstimate(), compat=prtCompat(mc), hasM=modelLoaded();
  var rail=[{title:'PF3DPrint — stages',items:[{id:'printers',label:'Printers'},{id:'setup',label:'Prepare'},{id:'orient',label:'Orientation'},{id:'infill',label:'Paint infill',n:PRT.zones.length?String(PRT.zones.length):''},{id:'slice',label:mc.process==='SLS'||mc.process==='MJF'?'Build packing':'Preview'},{id:'risk',label:'Failure prediction'},{id:'strength',label:'Strength & printability'},{id:'estimate',label:'Cost & time estimate'},{id:'farm',label:'Printer farm'},{id:'history',label:'History & traceability'},{id:'job',label:'Production job'}]}];
  var center='', insp='';
  var estInsp=inspSection('Estimate — live ('+mc.process+')', kv([
    ['Material used',fmt(E.usedCm3,1)+' cm³ · '+fmt(E.grams,0)+' g'+(E.supCm3?' (incl. '+fmt(E.supCm3,1)+' supports)':'')],
    ['Machine time / part',fmtDur(E.machineMins/E.perBuild)+(E.layers?' · '+E.layers+' layers':'')],
    ['Production time / part',fmtDur(E.prodPer)+(E.coolMins?' + share of '+fmtDur(E.coolMins)+' cool-down':'')],
    ['Unit cost','£'+fmt(E.unit,2)],['Batch × '+PRT.qty,'£'+fmt(E.batchTotal,2)+' · '+E.builds+' build'+(E.builds>1?'s':'')]]));
  if(!hasM) estInsp=inspSection('Estimate — needs a model','<p class="small mut">No model loaded — upload a model (STL / 3MF / STEP / OBJ) to slice it. Print settings, machine profiles and the paint tool are ready; estimates, orientation, strength and G-code need a model.</p>'+modelUploadBtn());
  if(mc.db) estInsp+=inspSection('Slicing profile — database profile', kv([['Printer',mc.name],['Build volume',prtVolStr(mc.vol)],['Manufacturer max', mc.row.tech==='Resin'? (mc.row.speedMax==null?'Not published':mc.row.speedMax+' mm/h (manufacturer max)') : (mc.row.speedMax==null?'Not published':mc.row.speedMax+' mm/s (toolhead max — not the speed used in this estimate)')],['Rate','£'+fmt(mc.rate,2)+' / h — process default, not measured for this printer']])+(mc.row.tech==='Resin'? '<p class="small mut">Resin time model: process constant, not per-printer.</p>' : ''));
  var machineCard=prtMyPrintersSection(mc, compat);
  if(step==='printers'){ var ps=prtPrintersStep(); center=ps.center; insp=ps.insp+estInsp; }
  else if(step==='setup'){ var controls='';
    if(mc.process==='FDM'){ controls='<dl class="kv"><dt>Layer height</dt><dd>'+PRT.layer+' mm</dd><dt>Walls</dt><dd>'+(E.effWalls==null?PRT.walls:fmt(E.effWalls,1))+' effective</dd><dt>Infill</dt><dd>'+PRT.pattern+' · '+(E.effInfill==null?PRT.infill:fmt(E.effInfill,1))+'% effective</dd><dt>Speed</dt><dd>'+PRT.speed+' mm/s</dd><dt>Supports</dt><dd>'+PRT.support+'</dd><dt>Adhesion</dt><dd>'+PRT.adhesion+'</dd></dl><p class="small mut" style="margin-top:8px">Laid out like Cura: printer, material and profile at the top, every setting in the categorised panel on the right — search it, change anything, then Slice. Painted infill &amp; wall zones live on their own stage.</p>'; }
    else if(mc.process==='MSLA'){ controls='<div class="field"><label>Layer height (mm)</label><select onchange="PRT.layer=Number(this.value);render()"><option value="0.025"'+(PRT.layer===0.025?' selected':'')+'>0.025 — ultra fine</option><option value="0.05"'+(PRT.layer===0.05?' selected':'')+'>0.05 — standard</option><option value="0.1"'+(PRT.layer===0.1?' selected':'')+'>0.10 — fast</option></select></div><div class="field"><label>Supports</label><select onchange="PRT.supLevel=this.value;render()"><option'+(PRT.supLevel==='Light'?' selected':'')+'>Light</option><option'+(PRT.supLevel==='Medium'?' selected':'')+'>Medium</option><option'+(PRT.supLevel==='Heavy'?' selected':'')+'>Heavy</option></select></div><p class="small mut">Exposure 2.2 s + lift cycle per layer, from the validated profile. Post-process on this profile: wash 6 min, UV cure 12 min — both counted in production time.</p>'; }
    else if(mc.process==='DMLS'){ controls='<div class="field"><label>Layer thickness (mm)</label><select onchange="PRT.layer=Number(this.value);render()"><option value="0.02"'+(PRT.layer===0.02?' selected':'')+'>0.02 — fine</option><option value="0.03"'+(PRT.layer===0.03?' selected':'')+'>0.03 — standard</option><option value="0.05"'+(PRT.layer===0.05?' selected':'')+'>0.05 — draft</option></select></div><div class="field"><label>Metal powder</label><select onchange="assignMat(this.value)"><option value="al6082"'+(proj().material==='al6082'?' selected':'')+'>Aluminium 6082 — £95 / kg</option><option value="ss316"'+(proj().material==='ss316'?' selected':'')+'>Stainless 316L — £120 / kg</option><option value="ti64"'+(proj().material==='ti64'?' selected':'')+'>Ti-6Al-4V — £390 / kg</option></select></div><div class="field"><label>Support strategy</label><select onchange="PRT.dmlsSup=this.value;render()"><option'+(PRT.dmlsSup==='Anchor block'?' selected':'')+'>Anchor block</option><option'+(PRT.dmlsSup==='Lattice anchors'?' selected':'')+'>Lattice anchors</option></select></div><p class="small mut">Metal supports are anchors against distortion, not overhang props — they are machined off after stress relief, and their volume is in the material estimate.</p>'; }
    else { controls='<p class="small" style="color:var(--ink2)">Powder processes need no supports and no infill settings: parts are nested in the chamber and the powder bed supports them. Material is priced on part volume plus the profile\'s refresh allowance; cool-down is elapsed time, not billed machine time.</p><dl class="kv"><dt>Parts per build</dt><dd>'+E.perBuild+' (measured footprint)</dd><dt>Cool-down</dt><dd>'+fmtDur(E.coolMins)+' per build — elapsed</dd></dl>'; }
    center=(hasM?'':'<div class="card" style="margin-bottom:12px">'+modelEmptyState('PF3DPrint','slice and prepare it')+'</div>')+machineCard+'<div class="vp" data-vp="print" style="height:330px"><div class="vphint">Build volume '+mc.vol[0]+' × '+mc.vol[1]+' mm · '+mc.process+' workflow</div></div><div class="grid g2" style="margin-top:12px"><div class="card"><h3>'+(mc.process==='SLS'||mc.process==='MJF'?'Nesting orientation':'Orientation')+'</h3><div class="row">'+['Flat (as designed)','On edge (X)','On edge (Y)','Flipped (top down)','Angled 45° (X)'].map(function(o){ return '<button class="'+(PRT.orient===o?'primary':'')+'"'+(hasM?'':' disabled')+' onclick="PRT.orient=\''+o+'\';logEvent(\'GeometryUpdated\',\'Print orientation: '+o+'\');render()">'+o+'</button>'; }).join('')+'</div><p class="small mut" style="margin-top:8px">Intelligent orientation scores every candidate on support volume, build time, bed contact, surface quality and strength direction — recommended: <b style="color:var(--ink)">'+(hasM? prtBestOrient().id+' ('+prtBestOrient().total+'/100)' : '— upload a model first')+'</b>. <button class="small" onclick="setStep(\'print\',\'orient\')">Compare all five</button></p></div><div class="card"><h3>'+mc.process+' profile</h3>'+controls+'</div></div>';
    insp=(mc.process==='FDM'? prtCuraPanel(E) : '')+estInsp; }
  else if(step==='slice'){ if(mc.process==='SLS'||mc.process==='MJF'){ center=machineCard+prtValidityCard()+'<div class="vp" data-vp="print" style="height:330px"><div class="vphint">Chamber '+mc.vol[0]+' × '+mc.vol[1]+' × '+mc.vol[2]+' mm — the loaded model nests '+E.perBuild+' per build</div></div><div class="card" style="margin-top:12px"><h3>Build packing — × '+PRT.qty+'</h3><dl class="kv"><dt>Parts per build</dt><dd>'+E.perBuild+'</dd><dt>Builds required</dt><dd>'+E.builds+'</dd><dt>Build time each</dt><dd>'+fmtDur(E.machineMins)+'</dd><dt>Cool-down each</dt><dd>'+fmtDur(E.coolMins)+' (elapsed, unbilled)</dd><dt>Depowder & finish</dt><dd>'+E.postMins+' min operator per build</dd></dl><p class="small mut" style="margin-top:8px">Powder builds are packed, not sliced layer-by-layer in this view; the packing count drives the machine-time share per part in the estimate.</p>'+(hasM?'<div class="row" style="margin-top:10px"><button class="primary" onclick="prtPrintPopup()">Print\u2026</button></div>':'')+'</div>'; }
    else { var _sl=PRT_SLICE.result;
      center=prtValidityCard()+'<div class="vp" data-vp="print" style="height:350px"><div class="vphint">Layer plane at '+fmt(E.partH*PRT.layerView/100,1)+' mm · '+mc.process+' @ '+PRT.layer+' mm layers'+(_sl?' · sliced: '+_sl.parsed.layerCount+' layers':'')+'</div></div>'
      +(mc.process!=='FDM'
        ? '<div class="card" style="margin-top:12px"><h3>Slicing — '+esc(mc.process)+' profile</h3><p class="small">The slicing engine is FDM-only in this version (CuraEngine 4.6.1-era produces FDM G-code; resin/MSLA output needs a separate solution). Switch to an FDM profile to slice this model.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="prtSetMachine(\'corexy220\')">Switch to CoreXY 220 (FDM)</button></div></div>'
        : '<div class="card" style="margin-top:12px"><h3>Slice — '+esc(mc.name)+'</h3>'
          +'<p class="small mut">Real slicing: CuraEngine 4.6.1-era (cura-wasm@1.5.2) runs in a background worker — the UI never blocks — one fresh worker per slice, cancellable, with the layer preview below scrubbing through the actual sliced layers. Time and filament come from the engine\'s metadata callback, not the G-code file header (which carries placeholders). Painted zones drive the effective infill and wall count in the toolpath; per-region densities inside the G-code are not built yet.</p>'
          +'<div class="row" style="margin-top:10px">'
          +(PRT_SLICE.busy
            ? '<button class="primary" disabled>Slicing… '+Math.round(PRT_SLICE.progress*100)+'%</button><button onclick="prtSliceCancel()">Cancel slice</button>'
            : '<button class="primary" onclick="prtSliceStart({force:true})">'+(_sl?'Re-slice':'Slice')+'</button>')
          +(_sl? '<button onclick="prtGcodeDownload()">Download G-code</button><button onclick="prtSliceSaveToVault()">Save job package to Vault</button>' : '')
          +((_sl&&_sl.key===prtSliceKey())? '<button class="primary" onclick="prtPrintPopup()">Print\u2026</button>' : '')
          +'</div>'
          +(PRT_SLICE.busy? '<div class="bar" style="margin-top:10px"><i id="prtSliceBar" style="width:'+Math.round(PRT_SLICE.progress*100)+'%"></i></div><p class="small mut" style="margin-top:6px"><span id="prtSlicePhase">'+esc(PRT_SLICE.phase)+'</span> · <span id="prtSlicePct">'+Math.round(PRT_SLICE.progress*100)+'%</span></p>' : '')
          +(PRT_SLICE.error? '<p class="small bad" style="margin-top:8px">'+esc(PRT_SLICE.error)+'</p>' : '')
          +'</div>'
          +prtSliceResultHTML()
          +(_sl? '<div class="card" style="margin-top:12px"><h3>Layer preview — actual sliced layers</h3><canvas id="prtLayerCv" width="720" height="420" style="width:100%;max-width:720px;background:#f2f3f5"></canvas><div class="field" style="margin-top:10px"><label>Scrub layers — <b class="mono" style="color:var(--ink)">layer '+(PRT_SLICE.viewLayer+1)+' of '+_sl.parsed.layerCount+'</b> · Z '+fmt(_sl.parsed.layers[PRT_SLICE.viewLayer].z,2)+' mm</label><input type="range" min="0" max="'+(_sl.parsed.layerCount-1)+'" value="'+PRT_SLICE.viewLayer+'" oninput="prtSliceScrub(this.value)"></div><p class="small mut">Top view of the toolpath on this layer, parsed from the same G-code file you download — orange outer wall, amber inner walls, green skin, blue infill, grey skirt, red support. The papaya plane in the viewport above tracks the same layer.</p></div>' : ''))
      +'<div class="field" style="margin-top:12px"><label>Scrub layers (model plane) — <b class="mono" style="color:var(--ink)">layer '+Math.round((E.layers||0)*PRT.layerView/100)+' of '+(E.layers||'—')+'</b></label><input type="range" min="1" max="100" value="'+PRT.layerView+'" oninput="PRT.layerView=Number(this.value);render()"></div><p class="small mut">The papaya plane scrubs through the loaded model at the chosen layer height.'+(PRT.zones.length?' Painted zones ('+PRT.zones.length+') are included in the estimate at their own densities and wall counts.':'')+'</p>';
      setTimeout(prtSliceDrawLayer,30); }
    insp=estInsp; }
  else if(step==='estimate'){ center='<h2 style="font-size:17px;margin-bottom:8px">Cost, material & production-time estimate</h2><div class="row" style="margin-bottom:12px"><span class="chip">'+mc.name+'</span><span class="chip">'+mc.process+'</span><span class="chip">'+E.matLabel+'</span></div><div class="field" style="max-width:300px"><label>Batch quantity — <b class="mono" style="color:var(--ink)">'+PRT.qty+'</b></label><input type="range" min="1" max="500" step="1" value="'+PRT.qty+'" oninput="PRT.qty=Number(this.value);render()"></div><div class="grid g2"><div class="card"><h3>Per part</h3><table><tbody>'
      +'<tr><td>Material used</td><td class="mono">'+fmt(E.usedCm3,1)+' cm³ · '+fmt(E.grams,0)+' g</td></tr>'
      +'<tr><td>of which supports</td><td class="mono">'+(E.supCm3?fmt(E.supCm3,1)+' cm³':(E.sliced?'in toolpath total':'none — powder bed'))+'</td></tr>'
      +'<tr><td>Material cost</td><td class="mono">£'+fmt(E.matCost,2)+'</td></tr>'
      +'<tr><td>Machine time</td><td class="mono">'+fmtDur(E.machineMins/E.perBuild)+' @ £'+fmt(mc.rate,2)+'/h → £'+fmt(E.machineCostPer,2)+'</td></tr>'
      +'<tr><td>Energy</td><td class="mono">£'+fmt(E.energyPer,2)+' ('+mc.power+' kW @ £0.24/kWh)</td></tr>'
      +'<tr><td>Operator (setup + post)</td><td class="mono">£'+fmt(E.operatorPer,2)+' @ £18/h</td></tr>'
      +'<tr><td>Production time</td><td class="mono">'+fmtDur(E.prodPer)+'</td></tr>'
      +'<tr><td><b>Unit cost</b></td><td class="mono"><b>£'+fmt(E.unit,2)+'</b></td></tr></tbody></table></div>'
      +'<div class="card"><h3>Batch × '+PRT.qty+'</h3><table><tbody>'
      +'<tr><td>Builds</td><td class="mono">'+E.builds+' ('+E.perBuild+' parts/build)</td></tr>'
      +'<tr><td>Total material</td><td class="mono">'+fmt(E.usedCm3*PRT.qty/1000,2)+' L · '+fmt(E.grams*PRT.qty/1000,2)+' kg</td></tr>'
      +'<tr><td>Total machine time</td><td class="mono">'+fmtDur(E.builds*E.machineMins)+'</td></tr>'
      +(E.coolMins?'<tr><td>Cool-down (elapsed)</td><td class="mono">'+fmtDur(E.coolMins)+' — not billed</td></tr>':'')
      +'<tr><td>Total elapsed</td><td class="mono">'+fmtDur(E.elapsedBatch)+'</td></tr>'
      +'<tr><td><b>Batch cost</b></td><td class="mono"><b>£'+fmt(E.batchTotal,2)+'</b></td></tr></tbody></table></div></div>'
      +'<p class="small mut" style="margin-top:10px">Every rate is stated: machine £/h from the validated profile, energy at £0.24/kWh, operator time at £18/h, material at the library or profile price. Change any input — layer height, infill, supports, machine, quantity — and the whole estimate recomputes. Multi-process orders and customer quotes are built in PF3DManufacture, not here.</p>';
    insp=estInsp+inspSection('Model per process','<p class="small mut">FDM: shell fraction from walls + infill over the solid volume. MSLA: solid volume + support fraction, time from layer count × exposure/lift cycle. SLS/MJF: chamber build time shared across the packed build, powder with refresh. DMLS: scan time from layer count, supports as anchors, stress relief in post.</p>'); }
  else if(step==='orient'){ var rows=prtOrientData(), best=prtBestOrient(); if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DPrint','measure orientations for it')+'</div>'; insp=estInsp; } else {
    center='<h2 style="font-size:17px;margin-bottom:6px">Intelligent orientation</h2><p class="small" style="color:var(--ink2);max-width:780px">Every candidate orientation is scored on the brief §4 objectives — support volume, build time (height), bed contact, surface quality and strength direction — with the trade-offs in the open. The recommendation is a score, not an instruction: you decide, and the estimate, failure risks and G-code all follow the choice.</p>'
    +'<div class="card"><table><thead><tr><th>Orientation</th><th>Score</th><th>Height</th><th>Supports</th><th>Overhang</th><th>Bed contact</th><th>Strength direction</th><th></th></tr></thead><tbody>'
    +rows.map(function(r){ return '<tr'+(PRT.orient===r.id?' class="sel"':'')+'><td><b>'+r.id+'</b>'+(r.id===best.id?' <span class="chip" style="border-color:var(--pap);color:var(--pap2)">Recommended</span>':'')+'<div class="small mut">'+r.note+'</div></td><td><div class="bar" style="width:90px"><i style="width:'+r.total+'%" class="'+(r.total>=70?'ok':r.total>=45?'warn':'bad')+'"></i></div><span class="mono small">'+r.total+'/100</span></td><td class="mono">'+r.h+' mm</td><td class="mono">'+fmt(r.sup,1)+' cm³</td><td class="mono">'+r.overhang.toLocaleString()+' mm²</td><td class="mono">'+r.contact.toLocaleString()+' mm²</td><td class="mono">'+r.str+'/100</td><td>'+(PRT.orient===r.id?'<span class="small ok">Active</span>':'<button class="small" onclick="prtOrientApply(\''+r.id+'\')">Apply</button>')+'</td></tr>'; }).join('')
    +'</tbody></table><p class="small mut" style="margin-top:8px">Weights: supports 30% · build time 25% · bed contact 25% · surface quality 20%; strength direction is reported alongside, not hidden inside the score. Height, overhang and bed contact are measured from the loaded model\'s triangles (overhang = downward-facing area beyond 45°); support volume is estimated from the overhang area on the validated profile model.</p></div>';
    insp=estInsp+inspSection('Current choice', kv([['Orientation',PRT.orient],['Recommended',best.id+' — '+best.total+'/100'],['Support volume',fmt(E.supCm3,1)+' cm³ ('+PRT.support+')'],['Layers',(E.layers||'—')+' @ '+PRT.layer+' mm']])); } }
  else if(step==='risk'){ var R=prtRisks();
    center='<h2 style="font-size:17px;margin-bottom:6px">Print failure prediction</h2><p class="small" style="color:var(--ink2);max-width:780px">An AI-assisted heuristic model over the actual geometry, orientation, settings and material — each risk shows its evidence and, where the app can fix it, a one-click mitigation. A prediction is not a guarantee (brief §4): it ranks what to fix before you commit material.</p>'
    +'<div class="card" style="margin-bottom:12px"><div class="spread"><b>Overall failure risk — '+R.grade+'</b><span class="mono">'+R.overall+'%</span></div><div class="bar" style="margin-top:8px"><i style="width:'+R.overall+'%" class="'+(R.overall>=55?'bad':R.overall>=32?'warn':'ok')+'"></i></div></div>'
    + R.risks.map(function(r){ return '<div class="card" style="margin-bottom:10px"><div class="spread"><b>'+r.name+'</b><span class="mono">'+r.pct+'%</span></div><div class="bar" style="margin-top:7px"><i style="width:'+r.pct+'%" class="'+(r.pct>=55?'bad':r.pct>=30?'warn':'ok')+'"></i></div><p class="small mut" style="margin-top:7px">'+r.ev+'</p><div style="margin-top:6px">'+r.fix+'</div></div>'; }).join('');
    insp=estInsp+inspSection('Model inputs','<p class="small mut">Geometry (overhang, contact, height), orientation, support &amp; adhesion choices, wall/infill state including painted zones, and the material\'s shrinkage/stringing behaviour from PF3DMaterials. Change any of them and the prediction recomputes.</p>'); }
  else if(step==='strength'){ var ST=prtStrength();
    center='<h2 style="font-size:17px;margin-bottom:6px">Engineering-aware strength &amp; printability</h2><p class="small" style="color:var(--ink2);max-width:780px">Built from validated material data ('+ST.pm.name+', tensile '+ST.pm.tensile+' MPa) and the brief §4 anisotropy model: layers bond weaker than they extrude, so the same part has two strengths. Indicative design guidance — <b>not a certified strength prediction</b>; PF3DStress and physical testing own sign-off.</p>'
    +'<div class="grid g2"><div class="card"><h3>Indicative strength — this orientation</h3><dl class="kv"><dt>In-plane (along layers)</dt><dd>≈ '+ST.inPlane+' MPa</dd><dt>Cross-layer (Z, weak axis)</dt><dd>≈ '+ST.cross+' MPa</dd><dt>Anisotropy assumption</dt><dd>Z ≈ 55% of in-plane</dd><dt>Orientation strength index</dt><dd>'+ST.od.str+'/100</dd></dl><p class="small mut" style="margin-top:8px">'+ST.od.note+'. Infill ('+(E.effInfill==null?PRT.infill:fmt(E.effInfill,0))+'% effective) and walls ('+(E.effWalls==null?PRT.walls:fmt(E.effWalls,1))+' effective) scale the in-plane figure; paint the loaded region thicker-walled to raise the cross-layer weak point.</p></div>'
    +'<div class="card"><h3>Printability checks</h3><table><tbody>'+ST.checks.map(function(c){ return '<tr><td><b>'+c[0]+'</b><div class="small mut">'+c[2]+'</div></td><td>'+(c[1]==='Pass'?'<span class="ok">Pass</span>':c[1]==='Fail'?'<span class="bad">Fail</span>':'<span class="warn">Warning</span>')+'</td></tr>'; }).join('')+'</tbody></table></div></div>';
    insp=estInsp+inspSection('Weak axis','<p class="small mut">Expected weak axis for '+PRT.orient+': cross-layer tension at layer boundaries under bending. If the real load case pulls across the layers, no orientation fixes that — it is a design change (in PF3DDesign), and this panel says so rather than scoring around it.</p>'); }
  else if(step==='farm'){ prtHistorySeed();
    center='<h2 style="font-size:17px;margin-bottom:6px">Printer farm</h2><p class="small" style="color:var(--ink2);max-width:780px">The registered fleet — in-house machines and bureau profiles — with last-reported status, the job on each, and the material actually loaded. Assign the current job only to a compatible, available machine; preparation and release stay on the Production job stage.</p>'
    + prtFleetRows().map(function(f,i){ var compat=f.process===mc.process; return '<div class="card menucard" style="margin-bottom:10px"><div class="spread"><div><b>'+f.name+'</b> <span class="chip">'+f.process+'</span> <span class="chip">'+f.status+'</span></div>'+(compat&&(f.status==='Idle'||f.status==='Queued')? '<button class="small primary" onclick="prtAssign('+i+')"'+(hasM?'':' disabled')+'>Assign PJ-2214</button>' : compat? '<span class="small mut">Busy</span>' : '<span class="small mut">Different process</span>')+'</div><dl class="kv" style="margin-top:7px"><dt>Current job</dt><dd style="font-family:var(--sans)">'+f.job+'</dd><dt>Loaded</dt><dd style="font-family:var(--sans)">'+f.mat+'</dd></dl>'+(f.status==='Printing'?'<div class="bar" style="margin-top:8px"><i style="width:'+f.prog+'%"></i></div><p class="small mut" style="margin-top:5px">'+f.prog+'% through the current job (last status report held in session)</p>':'')+'</div>'; }).join('')
    +'<p class="small mut">Fleet rules from the brief: jobs go only to compatible devices, printer credentials are handled separately from account sign-in, and a bureau profile is a validated service profile — not a claim of a live connection.</p>';
    insp=estInsp+inspSection('Queue for PJ-2214', kv([['Process needed',mc.process],['Compatible machines',String(prtFleetRows().filter(function(f){return f.process===mc.process;}).length)],['Batch','× '+PRT.qty+' · '+E.builds+' build'+(E.builds>1?'s':'')],['Est. machine time',fmtDur(E.builds*E.machineMins)]])); }
  else if(step==='history'){ prtHistorySeed();
    center='<h2 style="font-size:17px;margin-bottom:6px">Print history &amp; material traceability</h2><p class="small" style="color:var(--ink2);max-width:780px">Every job — completed, failed or released — chained to its model revision, machine profile and the material batch actually loaded, and mirrored into PFVault. Failed jobs stay in the record; that is what makes the chain worth anything.</p>'
    +'<div class="card menucard" style="margin-bottom:12px"><h3>Job history</h3><table><thead><tr><th>Job</th><th>When</th><th>Part · Rev</th><th>Machine</th><th>Material · batch</th><th>Used</th><th>Settings</th><th>Outcome</th></tr></thead><tbody>'
    + S.printHistory.map(function(h){ return '<tr><td class="mono">'+h.id+'</td><td class="small">'+h.when+'</td><td>'+esc(h.part)+' · '+h.rev+'</td><td class="small">'+h.machine+'</td><td class="small">'+h.mat+' · <span class="mono">'+h.batch+'</span></td><td class="mono">'+h.grams.toLocaleString()+' g</td><td class="small">'+h.settings+'</td><td>'+(h.outcome.indexOf('Failed')===0?'<span class="bad">'+h.outcome+'</span>':h.outcome.indexOf('Completed')===0?'<span class="ok">'+h.outcome+'</span>':h.outcome)+'</td></tr>'; }).join('')
    +'</tbody></table><div class="row" style="margin-top:10px"><button class="primary" onclick="prtTraceDownload()"'+(hasM?'':' disabled')+'>Download traceability record (JSON)</button><button onclick="openApp(\'vault\')">Open in PFVault</button></div></div>'
    +'<div class="card menucard"><h3>Material batches &amp; spools</h3><table><thead><tr><th>Spool / batch</th><th>Material</th><th>Batch</th><th>Remaining</th><th>Supplier</th></tr></thead><tbody>'
    + PRT_SPOOLS.map(function(s){ return '<tr><td class="mono">'+s.id+'</td><td>'+s.mat+'</td><td>'+s.batch+'</td><td class="mono">'+s.left+' g</td><td>'+s.sup+'</td></tr>'; }).join('')
    +'</tbody></table><p class="small mut" style="margin-top:8px">Releasing PJ-2214 writes its record here and a released asset into PFVault, and draws the batch grams down on the spool loaded for it ('+prtBatchFor(E)+').</p></div>';
    insp=estInsp+inspSection('Trace chain','<p class="small mut">Project '+esc(proj().name)+' Rev '+proj().rev+' → job PJ-2214 → '+mc.name+' ('+(mc.validated||'database profile')+') → '+E.matLabel+' · batch '+prtBatchFor(E)+'. Any link can be followed into PFVault, where the released job file is held as an asset.</p>'); }
  else if(step==='infill'){ if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DPrint','paint local infill zones on it')+'</div>'; insp=estInsp; } else { var P=PRT.paint, partH2=infPartH(), st2=infStats(), az=infActiveZone();
    var zoneChips=PRT.zones.map(function(z,i){ return '<button class="zchip '+(P.zone===i?'primary':'')+'" onclick="PRT.paint.zone='+i+';render()"><span class="zd" style="background:'+z.color+'"></span>'+esc(z.name)+' · '+z.pct+'% · '+(z.walls==null?PRT.walls:z.walls)+' walls</button>'; }).join('');
    center='<h2 style="font-size:17px;margin-bottom:6px">Paint infill — local density zones</h2>'
    +'<p class="small" style="color:var(--ink2);max-width:760px">Worked like paint-on supports (brief §3) and delivering the brief §4 local control — local infill and targeted reinforcement. <b>Set the infill % and wall thickness first, then paint the region that gets them:</b> raise infill and thicken walls where the part is weak, drop both where strength is not needed, and the base settings cover everything unpainted. Painting wall thickness per region is the part no mainstream slicer offers — here it is the same brush, the same zones. Painting is not surface-only: switch to the <b>section view</b> or paint directly in the cross-section to place infill <b>inside</b> the part. Painted regions drive the estimate in this build — each zone at its own density and wall count, classified against the loaded model\'s bounding box — and the slice honours them as the volume-weighted effective infill and wall count in the toolpath. Per-region densities inside the G-code are not built yet.</p>'
    +(mc.process!=='FDM'?'<div class="note" style="margin:10px 0">Local infill is an FDM slicing control on this build — '+mc.process+' parts are cured solid or powder-supported, so zones are kept with the job and take effect (estimate + G-code) when an FDM profile is selected. <button class="small" style="margin-left:6px" onclick="prtSetMachine(\'corexy220\')">Switch to CoreXY 220 (FDM)</button></div>':'')
    +'<div class="card" style="margin-bottom:12px"><h3>1 · Choose infill % and wall thickness — then paint with them</h3>'
    +'<div class="row" style="margin-bottom:8px">'+zoneChips+'<span class="row" style="gap:6px"><input type="number" min="0" max="100" step="5" value="'+P.newPct+'" style="width:70px" aria-label="New zone infill percent" oninput="PRT.paint.newPct=Math.max(0,Math.min(100,Number(this.value)||0))"><span class="small mut">% infill</span><input type="number" min="1" max="8" step="1" value="'+P.newWalls+'" style="width:56px" aria-label="New zone wall count" oninput="PRT.paint.newWalls=Math.max(1,Math.min(8,Number(this.value)||1))"><span class="small mut">walls ('+fmt(P.newWalls*0.45,2)+' mm)</span><button class="primary small" onclick="infNewZone()">+ New zone with these settings</button></span></div>'
    +(az?'<div class="grid g2"><div class="field"><label>Active zone — <b style="color:var(--ink)">'+esc(az.name)+'</b> infill <b class="mono" style="color:var(--ink)"><span id="infZonePctVal">'+az.pct+'</span>%</b></label><input type="range" min="0" max="100" step="5" value="'+az.pct+'" oninput="infZonePctLive(this.value)" onchange="render()"></div>'
      +'<div class="field"><label>Active zone wall thickness — <b class="mono" style="color:var(--ink)"><span id="infZoneWallsVal">'+(az.walls==null?PRT.walls:az.walls)+'</span> walls</b> ≈ <b class="mono" style="color:var(--ink)"><span id="infZoneWallsMm">'+fmt((az.walls==null?PRT.walls:az.walls)*0.45,2)+'</span> mm</b></label><input type="range" min="1" max="8" step="1" value="'+(az.walls==null?PRT.walls:az.walls)+'" oninput="infZoneWallsLive(this.value)" onchange="render()"></div></div>'
      +'<div class="row"><button class="small" onclick="infDelZone()">Delete active zone</button><button class="small" onclick="infQuick(\'boss\')">Quick paint: centre reinforcement 60% · 5 walls</button><button class="small" onclick="infQuick(\'light\')">Quick paint: lighten ends 10% · 2 walls</button><button class="small" onclick="infClearPaint()">Clear all paint</button></div>'
      :'<p class="small mut">No zones yet — set an infill % and wall count above and create the first zone, or use a quick paint.</p><div class="row"><button class="small" onclick="infQuick(\'boss\')">Quick paint: centre reinforcement 60% · 5 walls</button><button class="small" onclick="infQuick(\'light\')">Quick paint: lighten ends 10% · 2 walls</button></div>')
    +'<h3 style="margin-top:14px">2 · Brush &amp; reach</h3><div class="row">'
    +'<button class="'+(P.tool==='paint'?'primary':'')+'" onclick="PRT.paint.tool=\'paint\';render()">Paint</button><button class="'+(P.tool==='erase'?'primary':'')+'" onclick="PRT.paint.tool=\'erase\';render()">Erase</button>'
    +'<span class="small mut" style="margin-left:8px">Brush <b class="mono" style="color:var(--ink)"><span id="infBrushVal">'+P.brush+'</span> mm</b></span><input type="range" min="4" max="24" step="1" value="'+P.brush+'" style="width:130px" oninput="PRT.paint.brush=Number(this.value);var b=document.getElementById(\'infBrushVal\');if(b)b.textContent=this.value;drawInf()">'
    +'</div><div class="row" style="margin-top:8px"><span class="small mut">Paint reaches:</span>'
    +'<button class="small '+(P.reach==='through'?'primary':'')+'" onclick="PRT.paint.reach=\'through\';render()">Through whole height</button><button class="small '+(P.reach==='band'?'primary':'')+'" onclick="PRT.paint.reach=\'band\';render()">Section band at Z</button><button class="small '+(P.reach==='top'?'primary':'')+'" onclick="PRT.paint.reach=\'top\';render()">Top skin only (4 mm)</button></div>'
    +'<div class="row" style="margin-top:8px"><span class="small mut">View:</span>'
    +'<button class="small '+(P.view==='surface'?'primary':'')+'" onclick="PRT.paint.view=\'surface\';render()">Surface</button><button class="small '+(P.view==='xray'?'primary':'')+'" onclick="PRT.paint.view=\'xray\';render()">X-ray (see inside)</button><button class="small '+(P.view==='section'?'primary':'')+'" onclick="PRT.paint.view=\'section\';render()">Section (clip at Z)</button>'
    +'<span class="small mut" style="margin-left:8px">Section Z <b class="mono" style="color:var(--ink)"><span id="infZVal">'+fmt(P.z,1)+'</span> mm</b></span><input type="range" min="0" max="'+partH2+'" step="0.5" value="'+P.z+'" style="width:150px" oninput="PRT.paint.z=Number(this.value);var l=document.getElementById(\'infZVal\');if(l)l.textContent=Number(this.value).toFixed(1);drawInf()"></div>'
    +'<p class="small mut" style="margin-top:8px">Painted zones are modifier regions on the preparation, never edits to the source model. Zone classification uses the loaded model\'s bounding box in this build.</p></div>'
    +'<div class="card" style="margin-bottom:12px"><h3>Plan view — paint from above</h3><canvas id="infPlan" class="paintcv" width="720" height="500" aria-label="Plan view painting canvas"></canvas><p class="small mut" style="margin-top:6px">Drag on the part to paint the active zone at its % and wall thickness. With “Section band” reach, paint lands only around the section Z; with “Through”, it fills the full height under the brush.</p></div>'
    +'<div class="card"><h3>Section view — paint inside the part</h3><canvas id="infSec" class="paintcv" width="720" height="250" aria-label="Cross-section painting canvas"></canvas><p class="small mut" style="margin-top:6px">Cross-section at Y = 0 through the loaded model. Drag here to place a ball of the active zone’s infill and wall settings at that exact interior position — for cores and mid-height regions no surface painting can reach.</p>'
    +'<div class="row" style="margin-top:10px"><button class="primary" onclick="prtGcodeDownload()">Slice &amp; download G-code</button><button onclick="setStep(\'print\',\'slice\')">Open slice preview</button><button onclick="setStep(\'print\',\'estimate\')">See the cost &amp; time effect</button></div></div>';
    insp=estInsp+inspSection('Painted infill — live', kv([
      ['Base settings',PRT.infill+'% · '+PRT.walls+' walls (unpainted volume)'],
      ['Effective infill','<b>'+fmt(st2.eff,1)+'%</b> volume-weighted'],
      ['Effective walls','<b>'+fmt(st2.effWalls,1)+'</b> volume-weighted'],
      ['Painted volume',fmt(st2.paintedFrac,1)+'% of the part'],
      ['Zones',String(PRT.zones.length)]])
      +(PRT.zones.length? '<table style="margin-top:6px"><thead><tr><th>Zone</th><th>Infill</th><th>Walls</th><th>Share</th></tr></thead><tbody>'+PRT.zones.map(function(z,i){ return '<tr'+(P.zone===i?' class="sel"':'')+'><td><span class="zd" style="background:'+z.color+';width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:5px"></span>'+esc(z.name)+'</td><td class="mono">'+z.pct+'%</td><td class="mono">'+(z.walls==null?PRT.walls:z.walls)+' ('+fmt((z.walls==null?PRT.walls:z.walls)*0.45,2)+' mm)</td><td class="mono">'+fmt(st2.cov[i]||0,1)+'%</td></tr>'; }).join('')+'</tbody></table>' : '<p class="small mut">Nothing painted — the whole part slices at the base infill and wall count.</p>')
      +'<p class="small mut" style="margin-top:8px">The estimate reads the same painted regions, so material and time figures already include them — and a sliced result recomputes the estimate from the toolpath. Local density and wall thickness are preparation choices, not certified strength predictions (brief §4).</p>');
    setTimeout(infBind,30); } }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Production job</h2><div class="card"><h3>Job PJ-2214 — '+esc(S.model? S.model.name : proj().name)+' × '+PRT.qty+'</h3><dl class="kv"><dt>Machine profile</dt><dd style="font-family:var(--sans)">'+mc.name+'</dd><dt>Process</dt><dd>'+mc.process+'</dd><dt>Material</dt><dd style="font-family:var(--sans)">'+E.matLabel+'</dd><dt>Per part</dt><dd>'+fmt(E.grams,0)+' g · '+fmtDur(E.prodPer)+' · £'+fmt(E.unit,2)+'</dd><dt>Batch total</dt><dd>'+fmt(E.grams*PRT.qty/1000,2)+' kg · '+fmtDur(E.elapsedBatch)+' elapsed · £'+fmt(E.batchTotal,2)+'</dd>'+(PRT.zones.length?'<dt>Painted infill zones</dt><dd style="font-family:var(--sans)">'+PRT.zones.map(function(z){return esc(z.name)+' — '+z.pct+'% · '+(z.walls==null?PRT.walls:z.walls)+' walls';}).join(' · ')+' · effective '+fmt(E.effInfill==null?PRT.infill:E.effInfill,0)+'% · '+fmt(E.effWalls==null?PRT.walls:E.effWalls,1)+' walls</dd>':'')+'<dt>Release gate</dt><dd>Human approval required before the job is released</dd></dl><div class="row" style="margin-top:10px"><button class="primary" onclick="printRelease()"'+(hasM?'':' disabled')+'>Approve & release job</button><button onclick="prtGcodeDownload()"'+(hasM?'':' disabled')+'>Download G-code</button><button onclick="prtJobDownload()">Download job file (JSON)</button><button onclick="openApp(\'manufacture\')">Multi-process order? PF3DManufacture</button></div><div id="prtOut"></div></div>';
    insp=estInsp+inspSection('Scope','<p class="small mut">Print owns everything up to a released print job on one machine profile. Scheduling that job against other work, routing it through machining or moulding, and quoting it to a customer are PF3DManufacture\'s job — deliberately not duplicated here.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function prtJobDownload(){ var E=prtEstimate(); download('print-job-PJ-2214.json', JSON.stringify({job:'PJ-2214', project:proj().name, machine:E.mc.name, process:E.mc.process, material:E.matLabel, profile:{layer:PRT.layer, infill:PRT.infill, effectiveInfill:E.effInfill==null?PRT.infill:Number(fmt(E.effInfill,1)), walls:PRT.walls, effectiveWalls:E.effWalls==null?PRT.walls:Number(fmt(E.effWalls,1)), orient:PRT.orient}, paintedInfillZones:PRT.zones.map(function(z){return {name:z.name, infillPct:z.pct, walls:z.walls==null?PRT.walls:z.walls, wallThicknessMm:Number(fmt((z.walls==null?PRT.walls:z.walls)*0.45,2)), dabs:z.dabs.length};}), qty:PRT.qty, estimates:{gramsPerPart:Math.round(E.grams), usedCm3PerPart:Number(fmt(E.usedCm3,1)), productionMinsPerPart:Math.round(E.prodPer), unitCostGBP:Number(fmt(E.unit,2)), batchCostGBP:Number(fmt(E.batchTotal,2)), builds:E.builds}},null,2),'application/json'); logEvent('AssetRevisionCreated','Print job file downloaded — PJ-2214 ('+E.mc.process+', × '+PRT.qty+')'); }
function printRelease(){ if(!modelLoaded()){ toast('No model loaded — upload a model before releasing a job.'); return; } var E=prtEstimate(); prtHistorySeed(); logEvent('AssetRevisionCreated','Print job PJ-2214 approved and released by Paul ('+PRT.qty+' × '+proj().name+', '+E.mc.process+' on '+E.mc.name+')');
  var batch=prtBatchFor(E), grams=Math.round(E.grams*PRT.qty);
  S.printHistory.unshift({id:'PJ-2214', when:'Just now', part:proj().name, rev:proj().rev, machine:E.mc.name, process:E.mc.process, mat:(E.matLabel.split(' (')[0]), batch:batch, grams:grams, outcome:'Released — queued', settings:PRT.infill+'% base · '+(E.effInfill==null?PRT.infill:fmt(E.effInfill,0))+'% eff · '+(E.effWalls==null?PRT.walls:fmt(E.effWalls,1))+' walls eff · '+PRT.zones.length+' painted zones · '+PRT.pattern+' · '+PRT.support+' supports'});
  vaultRegisterAsset((S.model? S.model.name.replace(/\.[^.]+$/,'') : proj().name)+' — print job PJ-2214', 'PF3DPrint job', {note:'Released print job PJ-2214 · project Rev '+proj().rev+' · material batch '+batch, st:'Released'});
  projectInboundEvent({type:'print.released', app:'print', detail:'Print job PJ-2214 released ('+PRT.qty+' × '+proj().name+')'});
  for(var i=0;i<PRT_SPOOLS.length;i++){ if(PRT_SPOOLS[i].id===batch) PRT_SPOOLS[i].left=Math.max(0,PRT_SPOOLS[i].left-grams); }
  var el=document.getElementById('prtOut'); if(el) el.innerHTML='<p class="small ok" style="margin-top:10px">✓ Released by Paul — approval recorded in the event log. Job queued on the '+esc(E.mc.name)+' profile. History record written and a released asset filed in PFVault; batch '+batch+' drawn down by '+grams+' g.</p>'; toast('Print job released — history, Vault asset and material batch updated.'); }

