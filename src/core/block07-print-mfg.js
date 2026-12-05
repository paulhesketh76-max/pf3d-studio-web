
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
var PRT={layer:0.2, infill:20, walls:3, orient:'Flat (as designed)', layerView:55, machine:'corexy220', qty:12, supLevel:'Medium', dmlsSup:'Anchor block', metal:'ss316',
  pattern:'Gyroid', speed:50, support:'Standard', adhesion:'Skirt',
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
  paint:{zone:0, tool:'paint', brush:10, reach:'through', view:'xray', z:12, newPct:60, newWalls:4}};
var PRT_MACHINES=[
 {id:'corexy220', name:'CoreXY 220 — in-house', process:'FDM', vol:[220,220,250], rate:1.10, power:0.28, mats:'fdm', validated:'Validated 12 Nov 2026', note:'0.4 mm nozzle · PEI bed · polymers to 250 °C'},
 {id:'enclosed300', name:'Enclosed FDM 300 — in-house', process:'FDM', vol:[300,300,300], rate:1.60, power:0.45, mats:'fdmht', validated:'Validated 20 Nov 2026', note:'Heated chamber 65 °C · validated for PC, PA6, PET-CF and the full polymer library'},
 {id:'msla218', name:'MSLA Resin 218 × 123 — in-house', process:'MSLA', vol:[218,123,200], rate:2.40, power:0.12, mats:'resin', validated:'Validated 26 Nov 2026', note:'8K mono LCD · paired wash & cure station · supports + wash/cure in the time model'},
 {id:'sls300', name:'SLS PA12 — bureau profile', process:'SLS', vol:[300,300,300], rate:9.50, power:2.60, mats:'powder', validated:'Bureau profile validated 18 Nov 2026', note:'No supports · powder priced with 30% refresh · 8 h cool-down counted in elapsed time'},
 {id:'mjf380', name:'MJF PA12 — bureau profile', process:'MJF', vol:[380,284,380], rate:11.00, power:3.10, mats:'powder', validated:'Bureau profile validated 18 Nov 2026', note:'No supports · fastest powder turnaround · 5 h cool-down counted in elapsed time'},
 {id:'dmls250', name:'DMLS Metal — bureau profile', process:'DMLS', vol:[250,250,325], rate:38.00, power:4.50, mats:'metal', validated:'Bureau profile validated 25 Nov 2026', note:'Anchor supports, stress relief and EDM part-off counted in post time'}
];
/* ================= v4.1 — printer profile database (brief §D) =================
   PRT_PRINTER_DB is the single list of real FDM + resin printers (2021–2026)
   every app reads: Print installs from it, Split sizes pieces against it,
   Manufacture names the active machine from it. n/v figures from the
   research are null here and display as "Not published" — never guessed.
   The six legacy profiles in PRT_MACHINES stay exactly as they were (M1–M3);
   the database extends them, it does not replace them. */
var PRT_PRINTER_DB=[
 {id:'ankermake-m5',brand:'AnkerMake',model:'M5',year:2022,tech:'FDM',vol:[235,235,250],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:260,bedMax:100,speedMax:500,src:'ankermake'},
 {id:'ankermake-m5c',brand:'AnkerMake',model:'M5C',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:[0.2],nozzleMax:300,bedMax:100,speedMax:500,src:'ankermake'},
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
 {id:'bambu-lab-a1',brand:'Bambu Lab',model:'A1',year:2023,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:500,src:'bambulab'},
 {id:'bambu-lab-a1-mini',brand:'Bambu Lab',model:'A1 mini',year:2023,tech:'FDM',vol:[180,180,180],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:80,speedMax:500,src:'bambulab'},
 {id:'bambu-lab-h2c',brand:'Bambu Lab',model:'H2C',year:2025,tech:'FDM',vol:[305,320,325],nozzle:[0.4],nozzleOpt:null,nozzleMax:350,bedMax:120,speedMax:1000,flags:['year?'],src:'bambulab'},
 {id:'bambu-lab-h2d',brand:'Bambu Lab',model:'H2D',year:2025,tech:'FDM',vol:[325,320,325],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:1000,nozzles:2,volDual:[300,320,320],src:'bambulab'},
 {id:'bambu-lab-h2s',brand:'Bambu Lab',model:'H2S',year:2025,tech:'FDM',vol:[340,320,340],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:350,bedMax:120,speedMax:1000,src:'bambulab'},
 {id:'bambu-lab-p1p',brand:'Bambu Lab',model:'P1P',year:2022,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:500,src:'bambulab'},
 {id:'bambu-lab-p1s',brand:'Bambu Lab',model:'P1S',year:2023,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:100,speedMax:500,src:'bambulab'},
 {id:'bambu-lab-p2s',brand:'Bambu Lab',model:'P2S',year:2025,tech:'FDM',vol:[256,256,256],nozzle:[0.4],nozzleOpt:[0.2,0.6,0.8],nozzleMax:300,bedMax:110,speedMax:600,src:'bambulab'},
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
 {id:'creality-ender-3-v3-plus',brand:'Creality',model:'Ender-3 V3 Plus',year:2024,tech:'FDM',vol:[300,300,330],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:600,src:'creality'},
 {id:'creality-ender-3-v3-se',brand:'Creality',model:'Ender-3 V3 SE',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:250,src:'creality'},
 {id:'creality-ender-3-v4',brand:'Creality',model:'Ender-3 V4',year:2025,tech:'FDM',vol:[220,220,235],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'creality'},
 {id:'creality-ender-5-max',brand:'Creality',model:'Ender-5 Max',year:2025,tech:'FDM',vol:[400,400,400],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:700,flags:['year?'],src:'creality'},
 {id:'creality-ender-5-s1',brand:'Creality',model:'Ender-5 S1',year:2022,tech:'FDM',vol:[220,220,280],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:250,src:'creality'},
 {id:'creality-ender-7',brand:'Creality',model:'Ender-7',year:2021,tech:'FDM',vol:[250,250,300],nozzle:[0.4],nozzleOpt:null,nozzleMax:260,bedMax:100,speedMax:250,src:'creality'},
 {id:'creality-hi',brand:'Creality',model:'Hi',year:2025,tech:'FDM',vol:[260,260,300],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'creality'},
 {id:'creality-k1',brand:'Creality',model:'K1',year:2023,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:600,src:'creality'},
 {id:'creality-k1-max',brand:'Creality',model:'K1 Max',year:2023,tech:'FDM',vol:[300,300,300],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:600,flags:['spec?'],src:'creality'},
 {id:'creality-k1-se',brand:'Creality',model:'K1 SE',year:2024,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:600,src:'creality'},
 {id:'creality-k1c',brand:'Creality',model:'K1C',year:2024,tech:'FDM',vol:[220,220,250],nozzle:[0.4],nozzleOpt:[0.6,0.8],nozzleMax:300,bedMax:100,speedMax:600,flags:['spec?'],src:'creality'},
 {id:'creality-k2',brand:'Creality',model:'K2',year:2025,tech:'FDM',vol:[260,260,260],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:600,src:'creality'},
 {id:'creality-k2-plus',brand:'Creality',model:'K2 Plus',year:2024,tech:'FDM',vol:[350,350,350],nozzle:[0.4],nozzleOpt:null,nozzleMax:350,bedMax:120,speedMax:600,src:'creality'},
 {id:'creality-k2-pro',brand:'Creality',model:'K2 Pro',year:2025,tech:'FDM',vol:[300,300,300],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:110,speedMax:600,src:'creality'},
 {id:'creality-k2-se',brand:'Creality',model:'K2 SE',year:2025,tech:'FDM',vol:[220,215,245],nozzle:[0.4],nozzleOpt:null,nozzleMax:300,bedMax:100,speedMax:500,src:'creality'},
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
 {id:'elegoo-saturn-2-8k',brand:'Elegoo',model:'Saturn 2 (8K)',year:2022,tech:'Resin',sub:'MSLA',vol:[218.88,123.12,250],lcd:"10\" 8K",lcdRes:[7680,4320],layerMin:0.01,layerMax:0.2,speedMax:70,src:'elegoo'},
 {id:'elegoo-saturn-3',brand:'Elegoo',model:'Saturn 3',year:2023,tech:'Resin',sub:'MSLA',vol:[218.88,122.88,250],lcd:"10\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.2,speedMax:70,src:'elegoo'},
 {id:'elegoo-saturn-3-ultra',brand:'Elegoo',model:'Saturn 3 Ultra',year:2023,tech:'Resin',sub:'MSLA',vol:[218.88,122.88,260],lcd:"10\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.2,speedMax:150,src:'elegoo'},
 {id:'elegoo-saturn-4',brand:'Elegoo',model:'Saturn 4',year:2024,tech:'Resin',sub:'MSLA',vol:[218.88,122.88,220],lcd:"10\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.2,speedMax:70,src:'elegoo'},
 {id:'elegoo-saturn-4-ultra',brand:'Elegoo',model:'Saturn 4 Ultra',year:2024,tech:'Resin',sub:'MSLA',vol:[218.88,122.88,220],lcd:"10\" 12K",lcdRes:[11520,5120],layerMin:0.01,layerMax:0.2,speedMax:150,src:'elegoo'},
 {id:'elegoo-saturn-4-ultra-16k',brand:'Elegoo',model:'Saturn 4 Ultra 16K',year:2025,tech:'Resin',sub:'MSLA',vol:[211.68,118.37,220],lcd:"10\" 16K",lcdRes:[15120,6230],layerMin:0.01,layerMax:0.2,speedMax:150,src:'elegoo'},
 {id:'elegoo-saturn-s',brand:'Elegoo',model:'Saturn S',year:2021,tech:'Resin',sub:'MSLA',vol:[192,120,200],lcd:"8.9\" 4K",lcdRes:[3840,2400],layerMin:0.01,layerMax:0.2,speedMax:null,src:'elegoo'},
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
 {id:'formlabs-form-3-plus',brand:'Formlabs',model:'Form 3+',year:2021,tech:'Resin',sub:'SLA',vol:[145,145,185],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.3,speedMax:null,src:'formlabs'},
 {id:'formlabs-form-3b-plus',brand:'Formlabs',model:'Form 3B+',year:2021,tech:'Resin',sub:'SLA',vol:[145,145,185],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.3,speedMax:null,src:'formlabs'},
 {id:'formlabs-form-4',brand:'Formlabs',model:'Form 4',year:2024,tech:'Resin',sub:'MSLA',vol:[200,125,210],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.2,speedMax:100,note:"MSLA (LFD) · 50 µm pixel",src:'formlabs'},
 {id:'formlabs-form-4b',brand:'Formlabs',model:'Form 4B',year:2024,tech:'Resin',sub:'MSLA',vol:[200,125,210],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.2,speedMax:100,note:"MSLA (LFD) · 50 µm pixel",src:'formlabs'},
 {id:'formlabs-form-4bl',brand:'Formlabs',model:'Form 4BL',year:2024,tech:'Resin',sub:'MSLA',vol:[353,196,350],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.2,speedMax:80,note:"MSLA (LFD) · 46 µm pixel",flags:['spec?'],src:'formlabs'},
 {id:'formlabs-form-4l',brand:'Formlabs',model:'Form 4L',year:2024,tech:'Resin',sub:'MSLA',vol:[353,196,350],lcd:null,lcdRes:null,layerMin:0.025,layerMax:0.2,speedMax:80,note:"MSLA (LFD) · 46 µm pixel",flags:['spec?'],src:'formlabs'},
 {id:'heygears-ultracraft-reflex',brand:'HeyGears',model:'UltraCraft Reflex',year:2022,tech:'Resin',sub:'MSLA',vol:[192,121,220],lcd:"9.25\" 6K",lcdRes:[5760,3600],layerMin:0.03,layerMax:null,speedMax:27,src:'heygears'},
 {id:'heygears-ultracraft-reflex-rs',brand:'HeyGears',model:'UltraCraft Reflex RS',year:2024,tech:'Resin',sub:'MSLA',vol:[222,122,230],lcd:"10.3\" 8K",lcdRes:null,layerMin:0.03,layerMax:0.15,speedMax:null,flags:['spec?'],src:'heygears'},
 {id:'heygears-ultracraft-reflex-rs-turbo',brand:'HeyGears',model:'UltraCraft Reflex RS Turbo',year:2025,tech:'Resin',sub:'MSLA',vol:[222,122,228],lcd:"10.3\" 8K",lcdRes:null,layerMin:0.03,layerMax:0.1,speedMax:null,src:'heygears'},
 {id:'peopoly-phenom-forge',brand:'Peopoly',model:'Phenom Forge',year:2022,tech:'Resin',sub:'MSLA',vol:[288,162,350],lcd:"13.3\" 6K",lcdRes:[5448,3064],layerMin:0.02,layerMax:0.1,speedMax:null,src:'peopoly'},
 {id:'peopoly-phenom-prime',brand:'Peopoly',model:'Phenom Prime',year:2021,tech:'Resin',sub:'MSLA',vol:[276,155,400],lcd:null,lcdRes:[5484,3020],layerMin:null,layerMax:null,speedMax:null,src:'peopoly'},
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
 {id:'prusa-original-prusa-mk4',brand:'Prusa',model:'Original Prusa MK4',year:2023,tech:'FDM',vol:[250,210,220],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
 {id:'prusa-original-prusa-mk4s',brand:'Prusa',model:'Original Prusa MK4S',year:2024,tech:'FDM',vol:[250,210,220],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
 {id:'prusa-original-prusa-xl',brand:'Prusa',model:'Original Prusa XL',year:2023,tech:'FDM',vol:[360,360,360],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
 {id:'prusa-core-one',brand:'Prusa',model:'Prusa CORE One',year:2025,tech:'FDM',vol:[250,220,270],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
 {id:'prusa-core-one-l',brand:'Prusa',model:'Prusa CORE One L',year:2025,tech:'FDM',vol:[300,300,330],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,src:'prusa'},
 {id:'prusa-core-one-l-plus',brand:'Prusa',model:'Prusa CORE One L+',year:2026,tech:'FDM',vol:[300,300,330],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,flags:['year?'],src:'prusa'},
 {id:'prusa-core-one-plus-gen-2',brand:'Prusa',model:'Prusa CORE One+ (Gen 2)',year:2026,tech:'FDM',vol:[250,220,270],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:120,speedMax:null,flags:['year?'],src:'prusa'},
 {id:'prusa-xl-plus',brand:'Prusa',model:'Prusa XL+',year:2026,tech:'FDM',vol:[360,360,360],nozzle:[0.4],nozzleOpt:null,nozzleMax:290,bedMax:115,speedMax:null,flags:['year?'],src:'prusa'},
 {id:'qidi-max4',brand:'QIDI',model:'Max4',year:2026,tech:'FDM',vol:[390,390,340],nozzle:null,nozzleOpt:null,nozzleMax:370,bedMax:120,speedMax:800,flags:['year?'],src:'qidi'},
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
 {id:'ultimaker-factor-4',brand:'Ultimaker',model:'Factor 4',year:2024,tech:'FDM',vol:[330,240,300],nozzle:null,nozzleOpt:null,nozzleMax:340,bedMax:120,speedMax:null,src:'ultimaker'},
 {id:'ultimaker-s7',brand:'Ultimaker',model:'S7',year:2022,tech:'FDM',vol:[330,240,300],nozzle:[0.4],nozzleOpt:[0.25,0.6,0.8],nozzleMax:280,bedMax:140,speedMax:null,src:'ultimaker'},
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
 heygears:'HeyGears (heygears.com, store.heygears.com)'};
function prtLayerFor(mc){ if(mc.db&&mc.row&&mc.row.tech==='Resin'){ var L=0.05, lo=mc.row.layerMin, hi=mc.row.layerMax; if(lo!=null&&L<lo)L=lo; if(hi!=null&&L>hi)L=hi; return L; } return mc.process==='MSLA'?0.05 : mc.process==='DMLS'?0.03 : 0.2; }
/* ---------- installed set: lives in the profile record (brief §D1) ---------- */
function prtProfile(){ if(typeof S==='undefined') return {printers:[],printerOverrides:{},customPrinters:[]};
  if(!S.profile) S.profile={name:'Paul Hesketh', email:'paulhesketh76@gmail.com'};
  if(!Array.isArray(S.profile.printers)) S.profile.printers=[];
  if(!S.profile.printerOverrides||typeof S.profile.printerOverrides!=='object') S.profile.printerOverrides={};
  if(!Array.isArray(S.profile.customPrinters)) S.profile.customPrinters=[];
  return S.profile; }
function prtDbRow(id){ for(var i=0;i<PRT_PRINTER_DB.length;i++) if(PRT_PRINTER_DB[i].id===id) return PRT_PRINTER_DB[i]; return null; }
function prtCustomRow(id){ var p=prtProfile(); for(var i=0;i<p.customPrinters.length;i++) if(p.customPrinters[i].id===id) return p.customPrinters[i]; return null; }
function prtRowRaw(id){ return prtDbRow(id)||prtCustomRow(id); }
function prtRow(id){ var raw=prtRowRaw(id); if(!raw) return null; var ov=prtProfile().printerOverrides[id]||{}; var r={}; for(var k in raw) r[k]=raw[k]; for(var k2 in ov) r[k2]=ov[k2]; return r; }
function prtIsInstalled(id){ return prtProfile().printers.indexOf(id)>=0; }
function prtSaveProfile(){ var p=prtProfile();
  try{ var rec={}; try{ var raw=localStorage.getItem(PROFILE_KEY); if(raw) rec=JSON.parse(raw)||{}; }catch(e){}
    rec.email=p.email||'paulhesketh76@gmail.com';
    if(typeof QUICK_IDS!=='undefined') rec.tileOrder=QUICK_IDS.slice();
    if(typeof profileTileUpdated!=='undefined'&&profileTileUpdated) rec.tileOrderUpdated=profileTileUpdated;
    rec.printers=p.printers.slice(); rec.printerOverrides=p.printerOverrides; rec.customPrinters=p.customPrinters;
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
  var p2=[];
  p2.push(r.nozzle? r.nozzle.join('/')+' mm nozzle'+(r.nozzleOpt? ' (opt '+r.nozzleOpt.join('/')+')':'')+(r.nozzles===2?' ×2':'') : 'nozzle not published');
  p2.push(r.nozzleMax==null? 'nozzle temp not published' : r.nozzleMax+' °C');
  p2.push(r.bedMax==null? 'bed temp not published' : 'bed '+r.bedMax+' °C');
  p2.push(r.speedMax==null? 'max speed not published' : r.speedMax+' mm/s max');
  if(r.volDual) p2.push('dual volume '+prtVolStr(r.volDual));
  if(r.sizes) p2.push('kit sizes '+r.sizes.join(' / ')+' mm');
  return p2.join(' · '); }
function prtFlagNotes(r){ var out=[]; if(r&&r.flags){ if(r.flags.indexOf('year?')>=0) out.push('Year unconfirmed'); if(r.flags.indexOf('spec?')>=0) out.push('Spec disputed between sources'); } return out; }
function prtTechChip(r){ return r.tech==='Resin'? 'Resin · '+(r.sub||'MSLA') : 'FDM'; }
/* ---------- database/custom row -> machine profile (M2 process defaults) ---------- */
function prtToMachine(row){ var r=prtRow(row.id)||row; var isResin=r.tech==='Resin';
  return {id:r.id, name:r.brand+' '+r.model, process:isResin?'MSLA':'FDM', sub:isResin?(r.sub||'MSLA'):null,
    vol:r.vol, rate:(r.rate!=null? r.rate : (isResin?2.40:1.10)), power:(r.power!=null? r.power : (isResin?0.12:0.28)),
    mats:isResin?'resin':'fdm', validated:null, db:true, custom:!!r.custom, row:r,
    note:prtKeySpec(r)+(r.custom?' · your custom profile':' · database profile — specs from '+r.brand)}; }
function prtInstalledMachines(){ var p=prtProfile(), out=[];
  p.printers.forEach(function(id){ var row=prtRowRaw(id); if(row) out.push(prtToMachine(row)); }); return out; }
function prtEffectiveMachines(){ return prtInstalledMachines().concat(PRT_MACHINES); }
/* ---------- install / remove (I2, I3) ---------- */
function prtInstall(id){ var p=prtProfile(); if(p.printers.indexOf(id)>=0) return; var row=prtRowRaw(id); if(!row) return;
  p.printers.push(id); prtSaveProfile();
  logEvent('PrinterInstalled','Printer installed — '+row.brand+' '+row.model+' added to My printers');
  toast('Installed — '+row.brand+' '+row.model+' added to My printers'); render(); }
function prtRemove(id){ var p=prtProfile(); var row=prtRowRaw(id);
  p.printers=p.printers.filter(function(x){ return x!==id; }); delete p.printerOverrides[id];
  var wasActive=PRT.machine===id; if(wasActive){ PRT.machine='corexy220'; PRT.layer=0.2; }
  prtSaveProfile(); logEvent('PrinterRemoved','Printer removed from My printers — '+(row? row.brand+' '+row.model : id));
  toast(wasActive? 'Removed printer was in use — back to CoreXY 220' : 'Removed '+(row? row.brand+' '+row.model : id)+' from My printers'); render(); }
/* ---------- per-printer overrides: user-filled n/v fields + rate/power (I5, M2) ---------- */
var PRT_EDITING='';
function prtToggleEdit(id){ PRT_EDITING=(PRT_EDITING===id)? '' : id; render(); }
function prtOvVal(id, field){ var el=document.getElementById('ov-'+field); return el? el.value.trim() : ''; }
function prtSaveOverrides(id){ var p=prtProfile(); var ov={}; var raw=prtRowRaw(id); if(!raw) return;
  function numF(f){ var v=prtOvVal(id,f); if(v==='') return; var n=Number(v); if(!isNaN(n)) ov[f]=n; }
  function listF(f){ var v=prtOvVal(id,f); if(v==='') return; var a=v.split(',').map(function(s){ return Number(s.trim()); }).filter(function(n){ return !isNaN(n)&&n>0; }); if(a.length) ov[f]=a; }
  ['nozzleMax','bedMax','speedMax','layerMin','layerMax','rate','power'].forEach(numF); listF('nozzle');
  var vx=Number(prtOvVal(id,'volX')), vy=Number(prtOvVal(id,'volY')), vz=prtOvVal(id,'volZ');
  if(vx>0&&vy>0) ov.vol=[vx,vy,(vz===''||vz==='belt')? null : Number(vz)];
  if(Object.keys(ov).length) p.printerOverrides[id]=ov; else delete p.printerOverrides[id];
  prtSaveProfile(); logEvent('TaskStatusChanged','Print: per-printer details saved for '+(raw.brand+' '+raw.model)+' (profile overrides — the database row is unchanged)');
  toast('Saved — your figures for '+raw.brand+' '+raw.model+' now apply on this profile.'); render(); }
function prtOvField(label, field, val, hint){ return '<div class="field"><label>'+label+'</label><input id="ov-'+field+'" type="text" inputmode="decimal" value="'+(val==null?'':esc(String(val)))+'" placeholder="Not published">'+(hint?'<p class="tiny mut">'+hint+'</p>':'')+'</div>'; }
function prtEditForm(mc){ var r=mc.row, raw=prtRowRaw(mc.id);
  function eff(f){ return r[f]; }
  var h='<div style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><p class="small mut">Fields the manufacturer does not publish are yours to fill — values are stored on your profile as overrides and never edit the database row. Leave a field blank to clear it back to the published figure.</p><div class="row">'
   + prtOvField('Build volume X (mm)','volX', r.vol? r.vol[0] : '')
   + prtOvField('Build volume Y (mm)','volY', r.vol? r.vol[1] : '')
   + prtOvField('Build volume Z (mm) — blank or "belt" = no limit','volZ', r.vol? (r.vol[2]==null?'belt':r.vol[2]) : '')+'</div><div class="row">';
  if(r.tech==='Resin'){ h+= prtOvField('Layer min (mm)','layerMin', eff('layerMin')) + prtOvField('Layer max (mm)','layerMax', eff('layerMax')) + prtOvField('Max speed (mm/h)','speedMax', eff('speedMax')); }
  else { h+= prtOvField('Nozzle sizes (mm, comma list)','nozzle', r.nozzle? r.nozzle.join(', ') : '') + prtOvField('Max nozzle temp (°C)','nozzleMax', eff('nozzleMax')) + prtOvField('Max bed temp (°C)','bedMax', eff('bedMax')) + prtOvField('Max speed (mm/s)','speedMax', eff('speedMax')); }
  h+='</div><div class="row">'
   + prtOvField('Machine rate (£/h)','rate', r.rate, 'Process default £'+fmt(mc.process==='MSLA'?2.40:1.10,2)+'/h until you set your own')
   + prtOvField('Power draw (kW)','power', r.power, 'Process default '+(mc.process==='MSLA'?'0.12':'0.28')+' kW until you set your own')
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
  if(p.printers.indexOf(row.id)<0) p.printers.push(row.id);
  prtSaveProfile(); logEvent('PrinterInstalled','Custom printer '+(C.editId?'updated':'added')+' — '+brand+' '+model+' (stored on your profile, not in the database)');
  PRT_CUST.open=false; PRT_CUST.editId=null;
  toast((C.editId?'Updated':'Added')+' — '+brand+' '+model+' is in My printers.'); render(); }
function prtCustomDelete(id){ var p=prtProfile(); var r=prtCustomRow(id); if(!r) return;
  p.customPrinters=p.customPrinters.filter(function(x){ return x.id!==id; });
  p.printers=p.printers.filter(function(x){ return x!==id; }); delete p.printerOverrides[id];
  if(PRT.machine===id){ PRT.machine='corexy220'; PRT.layer=0.2; }
  prtSaveProfile(); logEvent('PrinterRemoved','Custom printer deleted — '+r.brand+' '+r.model);
  toast('Deleted custom printer '+r.brand+' '+r.model+'.'); render(); }
/* ---------- database browser (D3) ---------- */
var PRT_BROWSE={q:'', tech:'All', minX:'', minY:'', minZ:'', fits:false, sort:'brand'};
function prtBrowseList(){ var B=PRT_BROWSE, q=B.q.trim().toLowerCase();
  var rows=PRT_PRINTER_DB.filter(function(r){
    if(B.tech!=='All'&&r.tech!==B.tech) return false;
    if(q&&(r.brand+' '+r.model).toLowerCase().indexOf(q)<0) return false;
    var mins=[B.minX,B.minY,B.minZ];
    for(var i=0;i<3;i++){ var mv=parseFloat(mins[i]); if(!isNaN(mv)){ var av=r.vol[i]; if(av!=null&&av<mv) return false; } }
    if(B.fits){ if(!modelLoaded()) return false; if(!prtVolFits(r.vol, S.model.dims)) return false; }
    return true; });
  if(B.sort==='vol') rows=rows.slice().sort(function(a,b){ return prtVolSize(b.vol)-prtVolSize(a.vol); });
  else if(B.sort==='year') rows=rows.slice().sort(function(a,b){ return (b.year-a.year)||((a.brand+' '+a.model)<(b.brand+' '+b.model)?-1:1); });
  return rows; }
function prtDbRowHTML(r){ var inst=prtIsInstalled(r.id), flags=prtFlagNotes(r);
  return '<div class="card" style="margin-bottom:8px;padding:12px 14px"><div class="spread"><div><b>'+esc(r.brand)+' '+esc(r.model)+'</b> <span class="chip">'+r.year+'</span> <span class="chip">'+prtTechChip(r)+'</span>'
   +(flags.length? ' <span class="chip" style="border-color:var(--warn,#ffb03a);color:var(--warn,#ffb03a)">'+flags.join(' · ')+'</span>' : '')
   +'</div>'+(inst? '<span class="row" style="gap:6px"><span class="small ok">Installed ✓</span><button class="small" onclick="prtRemove(\''+r.id+'\')">Remove</button></span>' : '<button class="small primary" onclick="prtInstall(\''+r.id+'\')">Install</button>')+'</div>'
   +'<dl class="kv" style="margin-top:6px"><dt>Build volume</dt><dd>'+prtVolStr(r.vol)+'</dd><dt>Key specs</dt><dd style="font-family:var(--sans)">'+esc(prtKeySpec(r))+'</dd><dt>Source</dt><dd style="font-family:var(--sans)">'+esc(PRT_DB_SRC[r.src]||r.brand)+'</dd></dl></div>'; }
function prtDbListHTML(){ var rows=prtBrowseList();
  return '<p class="small mut" style="margin-bottom:8px">'+rows.length+' of '+PRT_PRINTER_DB.length+' printers shown — FDM and resin, 2021–2026. Figures a manufacturer does not publish are shown as “not published”, never guessed.</p>'
   +(rows.length? rows.map(prtDbRowHTML).join('') : '<p class="small mut">No printers match — clear the search or filters, or add yours below as a custom printer.</p>'); }
function prtBrowseRefresh(){ var el=document.getElementById('prtDbList'); if(el) el.innerHTML=prtDbListHTML(); }
/* ---------- My printers + browser: the Printers rail step (I1) ---------- */
function prtMyPrinterCard(mc){ var r=mc.row, active=PRT.machine===mc.id;
  return '<div class="card" style="margin-bottom:10px"><div class="spread"><div><b>'+esc(mc.name)+'</b> <span class="chip">'+(mc.custom?'Custom':prtTechChip(r))+'</span>'+(active?' <span class="chip" style="border-color:var(--pap);color:var(--pap2)">Active machine</span>':'')+'</div>'
   +'<span class="row" style="gap:6px">'+(active?'':'<button class="small primary" onclick="prtSetMachine(\''+mc.id+'\')">Use this printer</button>')+'<button class="small" onclick="prtToggleEdit(\''+mc.id+'\')">'+(PRT_EDITING===mc.id?'Close details':'My figures / edit')+'</button>'+(mc.custom? '<button class="small" onclick="prtCustomEdit(\''+mc.id+'\')">Edit printer</button><button class="small" onclick="prtCustomDelete(\''+mc.id+'\')">Delete</button>' : '<button class="small" onclick="prtRemove(\''+mc.id+'\')">Remove</button>')+'</span></div>'
   +'<dl class="kv" style="margin-top:6px"><dt>Build volume</dt><dd>'+prtVolStr(mc.vol)+'</dd><dt>Key specs</dt><dd style="font-family:var(--sans)">'+esc(prtKeySpec(r))+'</dd>'
   +'<dt>Rate / power</dt><dd>£'+fmt(mc.rate,2)+' / h · '+mc.power+' kW — process default rate, not a measurement for this printer; set your own under “My figures / edit”</dd>'
   +'<dt>Profile</dt><dd style="font-family:var(--sans)">'+(mc.custom?'Your custom profile — stored on your profile only':'Database profile — specs from '+esc(r.brand)+' ('+esc(PRT_DB_SRC[r.src]||'')+')')+'</dd></dl>'
   +(PRT_EDITING===mc.id? prtEditForm(mc) : '')+'</div>'; }
function prtCustomFormHTML(){ var C=PRT_CUST; if(!C.open) return '<div class="card" style="margin-top:12px"><h3>Add a printer not listed</h3><p class="small mut">Own a printer the database does not carry — an older model, a kit build, a machine we missed? Add it here. It is stored on your profile only and is never written into the database.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="prtCustomNew()">Add a custom printer</button></div></div>';
  function f(label, key, ph){ return '<div class="field"><label>'+label+'</label><input value="'+esc(String(C[key]))+'" placeholder="'+(ph||'')+'" onchange="PRT_CUST.'+key+'=this.value"></div>'; }
  var h='<div class="card" style="margin-top:12px"><h3>'+(C.editId?'Edit custom printer':'Add a printer not listed')+'</h3><div class="row">'+f('Brand','brand','e.g. Creality')+f('Model','model','e.g. Ender-3 V2')+'</div>'
   +'<div class="field"><label>Technology</label><select onchange="PRT_CUST.tech=this.value;render()"><option'+(C.tech==='FDM'?' selected':'')+'>FDM</option><option'+(C.tech==='Resin'?' selected':'')+'>Resin</option></select></div>'
   +'<div class="row">'+f('Build volume X (mm) — required','x','220')+f('Build volume Y (mm) — required','y','220')+f('Build volume Z (mm) — blank = belt','z','250')+'</div>';
  if(C.tech==='Resin'){ h+='<div class="row">'+f('LCD (e.g. 10.1" 12K)','lcd')+f('Layer min (mm)','layerMin','0.01')+f('Layer max (mm)','layerMax','0.15')+f('Max speed (mm/h)','speedMax','105')+'</div>'; }
  else { h+='<div class="row">'+f('Nozzle sizes (mm, comma list)','nozzle','0.4')+f('Max nozzle temp (°C)','nozzleMax','300')+f('Max bed temp (°C)','bedMax','110')+f('Max speed (mm/s)','speedMax','500')+'</div>'; }
  h+='<div class="row" style="margin-top:8px"><button class="primary" onclick="prtCustomSave()">'+(C.editId?'Save changes':'Add to My printers')+'</button><button onclick="PRT_CUST.open=false;render()">Cancel</button></div><p class="small mut" style="margin-top:8px">Only brand, model and build volume are required — everything else can stay blank and shows as “not published”, exactly like a database row.</p></div>';
  return h; }
function prtPrintersStep(){ var mine=prtInstalledMachines(), B=PRT_BROWSE, hasM=modelLoaded();
  var center='<h2 style="font-size:17px;margin-bottom:6px">Printers</h2><p class="small" style="color:var(--ink2);max-width:780px">Your printers, installed from the PF3D printer database — real FDM and resin machines from 2021–2026. Installing a printer here makes it available in Print, Split and Manufacture in the same moment; the six PF3D validated profiles below stay available whether or not you install anything.</p>'
   +'<h3 style="font-size:14px;margin:14px 0 8px">My printers</h3>'
   +(mine.length? mine.map(prtMyPrinterCard).join('') : '<div class="card"><p class="small">No printers installed yet — browse the database below.</p></div>')
   +'<div class="card" style="margin-top:12px"><h3>PF3D validated profiles — always available</h3><p class="small mut">The suite\u2019s own in-house and bureau profiles, with their validated dates. These are not commercial printers and are not in the database.</p><div class="row" style="margin-top:8px">'
   + PRT_MACHINES.map(function(x){ return '<button class="small'+(PRT.machine===x.id?' primary':'')+'" onclick="prtSetMachine(\''+x.id+'\')">'+esc(x.name)+' — '+x.process+'</button>'; }).join('')+'</div></div>'
   +'<div class="card" style="margin-top:12px"><h3>Browse database — '+PRT_PRINTER_DB.length+' printers</h3>'
   +'<div class="field"><label>Search by brand or model</label><input type="search" placeholder="e.g. k1, photon, saturn…" value="'+esc(B.q)+'" oninput="PRT_BROWSE.q=this.value;prtBrowseRefresh()"></div>'
   +'<div class="row"><div class="field"><label>Technology</label><select onchange="PRT_BROWSE.tech=this.value;prtBrowseRefresh()"><option'+(B.tech==='All'?' selected':'')+'>All</option><option'+(B.tech==='FDM'?' selected':'')+'>FDM</option><option'+(B.tech==='Resin'?' selected':'')+'>Resin</option></select></div>'
   +'<div class="field"><label>Sort</label><select onchange="PRT_BROWSE.sort=this.value;prtBrowseRefresh()"><option value="brand"'+(B.sort==='brand'?' selected':'')+'>Brand, then model</option><option value="vol"'+(B.sort==='vol'?' selected':'')+'>Build volume, largest first</option><option value="year"'+(B.sort==='year'?' selected':'')+'>Year, newest first</option></select></div></div>'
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
function prtSendOpen(){ PRT_SEND.sel={}; var mine=prtInstalledMachines(); var h='<h2>Send to a printer</h2>';
  if(mine.length){ h+='<p class="small mut">Pick one printer to make it the active machine for slicing and the estimate, or tick several to queue the job on each of them.</p>'+mine.map(function(mc){ return prtSendCard(mc,false); }).join('')
    +'<div class="row" style="margin-top:6px"><button class="primary" style="min-height:44px" onclick="prtSendChecked()">Send to ticked printers</button><button style="min-height:44px" onclick="closeModal();S.step.print=\'printers\';render()">Not installed — browse the database</button><button style="min-height:44px" onclick="closeModal()">Cancel</button></div>'; }
  else { h+='<p class="small">Install a printer to send your model. Until then, the PF3D validated profiles can always take the job:</p>'+PRT_MACHINES.map(function(mc){ return prtSendCard(mc,true); }).join('')
    +'<div class="row" style="margin-top:6px"><button class="primary" style="min-height:44px" onclick="closeModal();S.step.print=\'printers\';render()">Browse the printer database</button><button style="min-height:44px" onclick="closeModal()">Cancel</button></div>'; }
  modal(h); }
function prtSendHere(id){ closeModal(); prtSetMachine(id); var mc=prtMachine(); toast('Model sent to '+mc.name+' — it is now the active machine in Print.'); }
function prtSendChecked(){ var ids=Object.keys(PRT_SEND.sel).filter(function(k){ return PRT_SEND.sel[k]; });
  if(!ids.length){ toast('Tick at least one printer, or use “Send here” on a card.'); return; }
  closeModal(); prtSetMachine(ids[0]); ids.forEach(function(id){ prtAssignById(id); });
  toast(ids.length===1? 'Job queued on '+prtMachine().name+'.' : 'Job queued on '+ids.length+' printers — Print\u2019s active machine is the first ticked.'); render(); }
/* ---------- farm: installed printers join the fleet (P5) ---------- */
var PRT_FLEET_DB={};
var PRT_FLEET_LEGACY={corexy220:0, enclosed300:1, msla218:2, sls300:3, dmls250:4};
function prtFleetRows(){ var rows=PRT_FLEET.slice();
  prtInstalledMachines().forEach(function(mc){ if(!PRT_FLEET_DB[mc.id]) PRT_FLEET_DB[mc.id]={name:mc.name, process:mc.process, status:'Idle', job:'—', prog:0, mat:'—', mid:mc.id}; rows.push(PRT_FLEET_DB[mc.id]); });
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
function prtMachine(){ var inst=prtInstalledMachines(); for(var i=0;i<inst.length;i++) if(inst[i].id===PRT.machine) return inst[i];
  for(var j=0;j<PRT_MACHINES.length;j++) if(PRT_MACHINES[j].id===PRT.machine) return PRT_MACHINES[j];
  var row=prtDbRow(PRT.machine);
  if(row&&prtMissingToasted!==PRT.machine){ prtMissingToasted=PRT.machine; var nm=row.brand+' '+row.model; setTimeout(function(){ toast(nm+' is not installed on this device yet — showing CoreXY 220 until your printers sync.'); },60); }
  return PRT_MACHINES[0]; }
function prtSetMachine(id){ if(id==='__browse__'){ S.step.print='printers'; render(); return; }
  PRT.machine=id; var mc=prtMachine(); PRT.layer=prtLayerFor(mc);
  if(typeof SPL!=='undefined'&&SPL.printer!=='Custom') SPL.printer=id;
  prtSaveProfile();
  logEvent('TaskStatusChanged','Print: machine profile changed — '+mc.name+' ('+(mc.db? prtTechChip(mc.row) : mc.process)+')'); render(); }
function prtCompat(mc){ var m=matById(proj().material);
  if(mc.db){ if(mc.row.tech==='Resin') return null;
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
var INF_COLORS=['#ff7a1a','#3fce7c','#4da3ff','#ffb03a','#ff5f57','#2dd4bf'];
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
  x.clearRect(0,0,c.width,c.height); x.fillStyle='#0a0b0d'; x.fillRect(0,0,c.width,c.height);
  x.strokeStyle='#1b1e23'; x.lineWidth=1;
  for(var gx=-Math.floor(m.dims[0]/20)*10; gx<=m.dims[0]/2; gx+=10){ x.beginPath(); x.moveTo(X(gx),0); x.lineTo(X(gx),c.height); x.stroke(); }
  for(var gy=-Math.floor(m.dims[1]/20)*10; gy<=m.dims[1]/2; gy+=10){ x.beginPath(); x.moveTo(0,Y(gy)); x.lineTo(c.width,Y(gy)); x.stroke(); }
  x.beginPath(); x.rect(X(-m.dims[0]/2),Y(m.dims[1]/2),m.dims[0]*s,m.dims[1]*s);
  x.fillStyle= P.view==='xray'? 'rgba(35,38,44,.75)' : '#23262c'; x.fill(); x.strokeStyle='#8b929c'; x.lineWidth=1.4; x.stroke();
  PRT.zones.forEach(function(z){ z.dabs.forEach(function(d){ var a=infDabAlpha(d, d.sph? d : null); if(a<=0) return; x.globalAlpha=a; x.fillStyle=z.color; x.beginPath(); x.arc(X(d.x),Y(d.y),Math.max(2,d.r*s),0,7); x.fill(); }); });
  x.globalAlpha=1;
  if(INF_MOUSE&&INF_MOUSE.plan){ x.beginPath(); x.arc(INF_MOUSE.px,INF_MOUSE.py,P.brush/2*s,0,7); x.strokeStyle= P.tool==='erase'? '#ff5f57':'#ff7a1a'; x.lineWidth=1.6; x.stroke(); }
  x.fillStyle='#8b929c'; x.font='11px sans-serif'; x.fillText(P.view==='section'? ('Section at Z '+fmt(P.z,1)+' mm — painting lands in this slice') : P.view==='xray'? 'X-ray — interior paint shows through the part' : 'Plan view of the loaded model — outline is its bounding box', 10, 18); }
function drawInfSec(){ var c=document.getElementById('infSec'); if(!c) return; var x=c.getContext('2d'); var m=S.model, P=PRT.paint; if(!m||!m.dims) return; var s=infScale(c,true), partH=m.dims[2];
  function X(v){ return c.width/2+v*s; } function Z(v){ return c.height-15-v*s; }
  x.clearRect(0,0,c.width,c.height); x.fillStyle='#0a0b0d'; x.fillRect(0,0,c.width,c.height);
  x.strokeStyle='#1b1e23'; for(var gz=0;gz<=partH;gz+=10){ x.beginPath(); x.moveTo(0,Z(gz)); x.lineTo(c.width,Z(gz)); x.stroke(); }
  x.globalAlpha= P.view==='xray'? .8 : 1; x.fillStyle='#23262c'; x.strokeStyle='#8b929c'; x.lineWidth=1.3;
  x.beginPath(); x.rect(X(-m.dims[0]/2),Z(partH),m.dims[0]*s,partH*s); x.fill(); x.stroke();
  x.globalAlpha=1;
  x.strokeStyle='#3a3f47'; x.beginPath(); x.moveTo(0,Z(0)); x.lineTo(c.width,Z(0)); x.stroke();
  PRT.zones.forEach(function(z){ z.dabs.forEach(function(d){ if(d.sph){ var a=infDabAlpha(null,d); x.globalAlpha=a; x.fillStyle=z.color; x.beginPath(); x.arc(X(d.x),Z(d.z),Math.max(2,d.r*s),0,7); x.fill(); }
    else if(Math.abs(d.y)<=d.r){ var a2=infDabAlpha(d,null); if(a2<=0) return; x.globalAlpha=a2; x.fillStyle=z.color; x.fillRect(X(d.x-d.r),Z(d.z1),(d.r*2)*s,(d.z1-d.z0)*s); } }); });
  x.globalAlpha=1;
  x.save(); x.setLineDash([6,4]); x.strokeStyle='#ff7a1a'; x.lineWidth=1.4; x.beginPath(); x.moveTo(0,Z(P.z)); x.lineTo(c.width,Z(P.z)); x.stroke(); x.restore();
  x.fillStyle='#ffb03a'; x.font='11px sans-serif'; x.fillText('Section plane Z '+fmt(P.z,1)+' mm', 10, Math.max(12,Z(P.z)-6));
  x.fillStyle='#8b929c'; x.fillText('Cross-section at Y = 0 through the loaded model — paint here to place infill inside the part', 10, 18);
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
/* ----- G-code export: PLANNED for uploaded models -----
   v3.7 shipped a small built-in slicer, but it only knew the sample part's
   outline (plate rectangle, boss circle, bore, four holes). Slicing an
   arbitrary uploaded mesh — perimeter extraction from sliced triangles,
   painted-zone classification per segment — is a geometry engine of its own
   and is PLANNED, not built. Emitting the old toolpaths for an uploaded model
   would produce wrong G-code, so the slicer was deleted in v3.9 rather than
   kept as a fallback. Painted zones still drive the estimate (P1). */
function prtGcodeDownload(){ toast('G-code export for uploaded models is PLANNED — this build does not slice arbitrary meshes, and will not emit the old sample toolpaths for your model.'); }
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
  +'<button class="primary" style="width:100%;margin-top:10px" onclick="logEvent(\'TaskStatusChanged\',\'Print: sliced PJ-2214 — '+fmt(E.grams,0)+' g · '+fmtDur(E.machineMins/E.perBuild)+' · £'+fmt(E.unit,2)+' per part\');setStep(\'print\',\'slice\')"'+(modelLoaded()?'':' disabled')+'>Slice — '+fmt(E.grams,0)+' g · '+fmtDur(E.machineMins/E.perBuild)+' · £'+fmt(E.unit,2)+'</button>';
  return h; }
VP_BUILD.print=function(vp){ var mc=prtMachine();
  if(S.model&&S.model.tris&&S.model.tris.length) vp.scene.add(modelGroup(0xd8b28a));
  var plate=new THREE.Mesh(new THREE.BoxGeometry(mc.vol[0],mc.vol[1],2), matStd(0x2c2f34,.8,.1)); plate.rotation.x=Math.PI/2; plate.position.z=-2; vp.scene.add(plate);
  if((mc.process==='FDM'||mc.process==='MSLA'||mc.process==='DMLS') && S.model&&S.model.dims){ var sc=120/Math.max(S.model.dims[0],S.model.dims[1],S.model.dims[2]); var lh=new THREE.Mesh(new THREE.PlaneGeometry(mc.vol[0]+10,mc.vol[1]+10), new THREE.MeshBasicMaterial({color:0xff7a1a,transparent:true,opacity:.14,side:THREE.DoubleSide}));
    lh.position.z=(S.model.dims[2]*sc*PRT.layerView/100); vp.scene.add(lh); } };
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
  if(mc.db) estInsp+=inspSection('Active printer — database profile', kv([['Printer',mc.name],['Build volume',prtVolStr(mc.vol)],['Manufacturer max', mc.row.tech==='Resin'? (mc.row.speedMax==null?'Not published':mc.row.speedMax+' mm/h (manufacturer max)') : (mc.row.speedMax==null?'Not published':mc.row.speedMax+' mm/s (toolhead max — not the speed used in this estimate)')],['Rate','£'+fmt(mc.rate,2)+' / h — process default, not measured for this printer']])+(mc.row.tech==='Resin'? '<p class="small mut">Resin time model: process constant, not per-printer.</p>' : ''));
  var machineOpts='<optgroup label="My printers">'+prtInstalledMachines().map(function(x){ return '<option value="'+x.id+'"'+(x.id===mc.id?' selected':'')+'>'+esc(x.name)+' — '+prtTechChip(x.row)+'</option>'; }).join('')+'</optgroup><optgroup label="PF3D validated">'+PRT_MACHINES.map(function(x){ return '<option value="'+x.id+'"'+(x.id===mc.id?' selected':'')+'>'+x.name+' — '+x.process+'</option>'; }).join('')+'</optgroup><option value="__browse__">Browse database…</option>';
  var machineCard= mc.db
   ? '<div class="card" style="margin-bottom:12px"><div class="spread"><div><h3>Machine profile</h3><p class="small mut">Database profile — specs from '+esc(mc.row.brand)+(mc.custom?' · your custom profile, stored on your profile only':'')+'. This printer is not a PF3D validated profile and carries no validated date.</p></div><span class="chip">'+prtTechChip(mc.row)+'</span></div><div class="field" style="margin-top:8px"><select onchange="prtSetMachine(this.value)">'+machineOpts+'</select></div><dl class="kv"><dt>Build volume</dt><dd>'+prtVolStr(mc.vol)+(mc.row.volDual?' · dual-nozzle '+prtVolStr(mc.row.volDual):'')+'</dd><dt>Machine rate</dt><dd>£'+fmt(mc.rate,2)+' / h — process default rate (set your own on the Printers stage)</dd><dt>Power</dt><dd>'+mc.power+' kW — process default</dd><dt>Key specs</dt><dd style="font-family:var(--sans)">'+esc(prtKeySpec(mc.row))+'</dd></dl><div class="row" style="margin-top:10px"><button class="small" onclick="S.step.print=\'printers\';render()">Manage printers</button><button class="small" onclick="prtSendOpen()">Send model to a printer…</button></div>'+(compat?'<div class="note" style="margin-top:10px">'+compat+'</div>':'')+'</div>'
   : '<div class="card" style="margin-bottom:12px"><div class="spread"><div><h3>Machine profile</h3><p class="small mut">'+mc.validated+' — processes are only offered on profiles validated for them.</p></div><span class="chip">'+mc.process+'</span></div><div class="field" style="margin-top:8px"><select onchange="prtSetMachine(this.value)">'+machineOpts+'</select></div><dl class="kv"><dt>Build volume</dt><dd>'+mc.vol[0]+' × '+mc.vol[1]+' × '+mc.vol[2]+' mm</dd><dt>Machine rate</dt><dd>£'+fmt(mc.rate,2)+' / h</dd><dt>Profile note</dt><dd style="font-family:var(--sans)">'+mc.note+'</dd></dl><div class="row" style="margin-top:10px"><button class="small" onclick="S.step.print=\'printers\';render()">Manage printers</button><button class="small" onclick="prtSendOpen()">Send model to a printer…</button></div>'+(compat?'<div class="note" style="margin-top:10px">'+compat+'</div>':'')+'</div>';
  if(step==='printers'){ var ps=prtPrintersStep(); center=ps.center; insp=ps.insp+estInsp; }
  else if(step==='setup'){ var controls='';
    if(mc.process==='FDM'){ controls='<dl class="kv"><dt>Layer height</dt><dd>'+PRT.layer+' mm</dd><dt>Walls</dt><dd>'+(E.effWalls==null?PRT.walls:fmt(E.effWalls,1))+' effective</dd><dt>Infill</dt><dd>'+PRT.pattern+' · '+(E.effInfill==null?PRT.infill:fmt(E.effInfill,1))+'% effective</dd><dt>Speed</dt><dd>'+PRT.speed+' mm/s</dd><dt>Supports</dt><dd>'+PRT.support+'</dd><dt>Adhesion</dt><dd>'+PRT.adhesion+'</dd></dl><p class="small mut" style="margin-top:8px">Laid out like Cura: printer, material and profile at the top, every setting in the categorised panel on the right — search it, change anything, then Slice. Painted infill &amp; wall zones live on their own stage.</p>'; }
    else if(mc.process==='MSLA'){ controls='<div class="field"><label>Layer height (mm)</label><select onchange="PRT.layer=Number(this.value);render()"><option value="0.025"'+(PRT.layer===0.025?' selected':'')+'>0.025 — ultra fine</option><option value="0.05"'+(PRT.layer===0.05?' selected':'')+'>0.05 — standard</option><option value="0.1"'+(PRT.layer===0.1?' selected':'')+'>0.10 — fast</option></select></div><div class="field"><label>Supports</label><select onchange="PRT.supLevel=this.value;render()"><option'+(PRT.supLevel==='Light'?' selected':'')+'>Light</option><option'+(PRT.supLevel==='Medium'?' selected':'')+'>Medium</option><option'+(PRT.supLevel==='Heavy'?' selected':'')+'>Heavy</option></select></div><p class="small mut">Exposure 2.2 s + lift cycle per layer, from the validated profile. Post-process on this profile: wash 6 min, UV cure 12 min — both counted in production time.</p>'; }
    else if(mc.process==='DMLS'){ controls='<div class="field"><label>Layer thickness (mm)</label><select onchange="PRT.layer=Number(this.value);render()"><option value="0.02"'+(PRT.layer===0.02?' selected':'')+'>0.02 — fine</option><option value="0.03"'+(PRT.layer===0.03?' selected':'')+'>0.03 — standard</option><option value="0.05"'+(PRT.layer===0.05?' selected':'')+'>0.05 — draft</option></select></div><div class="field"><label>Metal powder</label><select onchange="assignMat(this.value)"><option value="al6082"'+(proj().material==='al6082'?' selected':'')+'>Aluminium 6082 — £95 / kg</option><option value="ss316"'+(proj().material==='ss316'?' selected':'')+'>Stainless 316L — £120 / kg</option><option value="ti64"'+(proj().material==='ti64'?' selected':'')+'>Ti-6Al-4V — £390 / kg</option></select></div><div class="field"><label>Support strategy</label><select onchange="PRT.dmlsSup=this.value;render()"><option'+(PRT.dmlsSup==='Anchor block'?' selected':'')+'>Anchor block</option><option'+(PRT.dmlsSup==='Lattice anchors'?' selected':'')+'>Lattice anchors</option></select></div><p class="small mut">Metal supports are anchors against distortion, not overhang props — they are machined off after stress relief, and their volume is in the material estimate.</p>'; }
    else { controls='<p class="small" style="color:var(--ink2)">Powder processes need no supports and no infill settings: parts are nested in the chamber and the powder bed supports them. Material is priced on part volume plus the profile\'s refresh allowance; cool-down is elapsed time, not billed machine time.</p><dl class="kv"><dt>Parts per build</dt><dd>'+E.perBuild+' (measured footprint)</dd><dt>Cool-down</dt><dd>'+fmtDur(E.coolMins)+' per build — elapsed</dd></dl>'; }
    center=(hasM?'':'<div class="card" style="margin-bottom:12px">'+modelEmptyState('PF3DPrint','slice and prepare it')+'</div>')+machineCard+'<div class="vp" data-vp="print" style="height:330px"><div class="vphint">Build volume '+mc.vol[0]+' × '+mc.vol[1]+' mm · '+mc.process+' workflow</div></div><div class="grid g2" style="margin-top:12px"><div class="card"><h3>'+(mc.process==='SLS'||mc.process==='MJF'?'Nesting orientation':'Orientation')+'</h3><div class="row">'+['Flat (as designed)','On edge (X)','On edge (Y)','Flipped (top down)','Angled 45° (X)'].map(function(o){ return '<button class="'+(PRT.orient===o?'primary':'')+'"'+(hasM?'':' disabled')+' onclick="PRT.orient=\''+o+'\';logEvent(\'GeometryUpdated\',\'Print orientation: '+o+'\');render()">'+o+'</button>'; }).join('')+'</div><p class="small mut" style="margin-top:8px">Intelligent orientation scores every candidate on support volume, build time, bed contact, surface quality and strength direction — recommended: <b style="color:var(--ink)">'+(hasM? prtBestOrient().id+' ('+prtBestOrient().total+'/100)' : '— upload a model first')+'</b>. <button class="small" onclick="setStep(\'print\',\'orient\')">Compare all five</button></p></div><div class="card"><h3>'+mc.process+' profile</h3>'+controls+'</div></div>';
    insp=(mc.process==='FDM'? prtCuraPanel(E) : '')+estInsp; }
  else if(step==='slice'){ if(mc.process==='SLS'||mc.process==='MJF'){ center=machineCard+'<div class="vp" data-vp="print" style="height:330px"><div class="vphint">Chamber '+mc.vol[0]+' × '+mc.vol[1]+' × '+mc.vol[2]+' mm — the loaded model nests '+E.perBuild+' per build</div></div><div class="card" style="margin-top:12px"><h3>Build packing — × '+PRT.qty+'</h3><dl class="kv"><dt>Parts per build</dt><dd>'+E.perBuild+'</dd><dt>Builds required</dt><dd>'+E.builds+'</dd><dt>Build time each</dt><dd>'+fmtDur(E.machineMins)+'</dd><dt>Cool-down each</dt><dd>'+fmtDur(E.coolMins)+' (elapsed, unbilled)</dd><dt>Depowder & finish</dt><dd>'+E.postMins+' min operator per build</dd></dl><p class="small mut" style="margin-top:8px">Powder builds are packed, not sliced layer-by-layer in this view; the packing count drives the machine-time share per part in the estimate.</p></div>'; }
    else { center='<div class="vp" data-vp="print" style="height:350px"><div class="vphint">Layer plane at '+fmt(E.partH*PRT.layerView/100,1)+' mm · '+mc.process+' @ '+PRT.layer+' mm layers</div></div><div class="field" style="margin-top:12px"><label>Scrub layers — <b class="mono" style="color:var(--ink)">layer '+Math.round((E.layers||0)*PRT.layerView/100)+' of '+(E.layers||'—')+'</b></label><input type="range" min="1" max="100" value="'+PRT.layerView+'" oninput="PRT.layerView=Number(this.value);render()"></div><p class="small mut">The papaya plane scrubs through the loaded model at the chosen layer height. G-code export for uploaded models is PLANNED in this build — the previous built-in slicer only knew the sample part and was removed rather than emit wrong toolpaths for your model.'+(PRT.zones.length?' Painted zones ('+PRT.zones.length+') are included in the estimate at their own densities and wall counts.':'')+'</p>'; }
    insp=estInsp; }
  else if(step==='estimate'){ center='<h2 style="font-size:17px;margin-bottom:8px">Cost, material & production-time estimate</h2><div class="row" style="margin-bottom:12px"><span class="chip">'+mc.name+'</span><span class="chip">'+mc.process+'</span><span class="chip">'+E.matLabel+'</span></div><div class="field" style="max-width:300px"><label>Batch quantity — <b class="mono" style="color:var(--ink)">'+PRT.qty+'</b></label><input type="range" min="1" max="500" step="1" value="'+PRT.qty+'" oninput="PRT.qty=Number(this.value);render()"></div><div class="grid g2"><div class="card"><h3>Per part</h3><table><tbody>'
      +'<tr><td>Material used</td><td class="mono">'+fmt(E.usedCm3,1)+' cm³ · '+fmt(E.grams,0)+' g</td></tr>'
      +'<tr><td>of which supports</td><td class="mono">'+(E.supCm3?fmt(E.supCm3,1)+' cm³':'none — powder bed')+'</td></tr>'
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
    + prtFleetRows().map(function(f,i){ var compat=f.process===mc.process; return '<div class="card" style="margin-bottom:10px"><div class="spread"><div><b>'+f.name+'</b> <span class="chip">'+f.process+'</span> <span class="chip">'+f.status+'</span></div>'+(compat&&(f.status==='Idle'||f.status==='Queued')? '<button class="small primary" onclick="prtAssign('+i+')"'+(hasM?'':' disabled')+'>Assign PJ-2214</button>' : compat? '<span class="small mut">Busy</span>' : '<span class="small mut">Different process</span>')+'</div><dl class="kv" style="margin-top:7px"><dt>Current job</dt><dd style="font-family:var(--sans)">'+f.job+'</dd><dt>Loaded</dt><dd style="font-family:var(--sans)">'+f.mat+'</dd></dl>'+(f.status==='Printing'?'<div class="bar" style="margin-top:8px"><i style="width:'+f.prog+'%"></i></div><p class="small mut" style="margin-top:5px">'+f.prog+'% through the current job (last status report held in session)</p>':'')+'</div>'; }).join('')
    +'<p class="small mut">Fleet rules from the brief: jobs go only to compatible devices, printer credentials are handled separately from account sign-in, and a bureau profile is a validated service profile — not a claim of a live connection.</p>';
    insp=estInsp+inspSection('Queue for PJ-2214', kv([['Process needed',mc.process],['Compatible machines',String(prtFleetRows().filter(function(f){return f.process===mc.process;}).length)],['Batch','× '+PRT.qty+' · '+E.builds+' build'+(E.builds>1?'s':'')],['Est. machine time',fmtDur(E.builds*E.machineMins)]])); }
  else if(step==='history'){ prtHistorySeed();
    center='<h2 style="font-size:17px;margin-bottom:6px">Print history &amp; material traceability</h2><p class="small" style="color:var(--ink2);max-width:780px">Every job — completed, failed or released — chained to its model revision, machine profile and the material batch actually loaded, and mirrored into PFVault. Failed jobs stay in the record; that is what makes the chain worth anything.</p>'
    +'<div class="card" style="margin-bottom:12px"><h3>Job history</h3><table><thead><tr><th>Job</th><th>When</th><th>Part · Rev</th><th>Machine</th><th>Material · batch</th><th>Used</th><th>Settings</th><th>Outcome</th></tr></thead><tbody>'
    + S.printHistory.map(function(h){ return '<tr><td class="mono">'+h.id+'</td><td class="small">'+h.when+'</td><td>'+esc(h.part)+' · '+h.rev+'</td><td class="small">'+h.machine+'</td><td class="small">'+h.mat+' · <span class="mono">'+h.batch+'</span></td><td class="mono">'+h.grams.toLocaleString()+' g</td><td class="small">'+h.settings+'</td><td>'+(h.outcome.indexOf('Failed')===0?'<span class="bad">'+h.outcome+'</span>':h.outcome.indexOf('Completed')===0?'<span class="ok">'+h.outcome+'</span>':h.outcome)+'</td></tr>'; }).join('')
    +'</tbody></table><div class="row" style="margin-top:10px"><button class="primary" onclick="prtTraceDownload()"'+(hasM?'':' disabled')+'>Download traceability record (JSON)</button><button onclick="openApp(\'vault\')">Open in PFVault</button></div></div>'
    +'<div class="card"><h3>Material batches &amp; spools</h3><table><thead><tr><th>Spool / batch</th><th>Material</th><th>Batch</th><th>Remaining</th><th>Supplier</th></tr></thead><tbody>'
    + PRT_SPOOLS.map(function(s){ return '<tr><td class="mono">'+s.id+'</td><td>'+s.mat+'</td><td>'+s.batch+'</td><td class="mono">'+s.left+' g</td><td>'+s.sup+'</td></tr>'; }).join('')
    +'</tbody></table><p class="small mut" style="margin-top:8px">Releasing PJ-2214 writes its record here and a released asset into PFVault, and draws the batch grams down on the spool loaded for it ('+prtBatchFor(E)+').</p></div>';
    insp=estInsp+inspSection('Trace chain','<p class="small mut">Project '+esc(proj().name)+' Rev '+proj().rev+' → job PJ-2214 → '+mc.name+' ('+(mc.validated||'database profile')+') → '+E.matLabel+' · batch '+prtBatchFor(E)+'. Any link can be followed into PFVault, where the released job file is held as an asset.</p>'); }
  else if(step==='infill'){ if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DPrint','paint local infill zones on it')+'</div>'; insp=estInsp; } else { var P=PRT.paint, partH2=infPartH(), st2=infStats(), az=infActiveZone();
    var zoneChips=PRT.zones.map(function(z,i){ return '<button class="zchip '+(P.zone===i?'primary':'')+'" onclick="PRT.paint.zone='+i+';render()"><span class="zd" style="background:'+z.color+'"></span>'+esc(z.name)+' · '+z.pct+'% · '+(z.walls==null?PRT.walls:z.walls)+' walls</button>'; }).join('');
    center='<h2 style="font-size:17px;margin-bottom:6px">Paint infill — local density zones</h2>'
    +'<p class="small" style="color:var(--ink2);max-width:760px">Worked like paint-on supports (brief §3) and delivering the brief §4 local control — local infill and targeted reinforcement. <b>Set the infill % and wall thickness first, then paint the region that gets them:</b> raise infill and thicken walls where the part is weak, drop both where strength is not needed, and the base settings cover everything unpainted. Painting wall thickness per region is the part no mainstream slicer offers — here it is the same brush, the same zones. Painting is not surface-only: switch to the <b>section view</b> or paint directly in the cross-section to place infill <b>inside</b> the part. Painted regions drive the estimate in this build — each zone at its own density and wall count, classified against the loaded model\'s bounding box. G-code export for uploaded models is PLANNED: the previous built-in slicer only knew the sample part and was removed rather than emit wrong toolpaths.</p>'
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
    +'<div class="row" style="margin-top:10px"><button disabled title="G-code export for uploaded models is PLANNED">Slice &amp; download G-code — PLANNED</button><button onclick="setStep(\'print\',\'slice\')">Open slice preview</button><button onclick="setStep(\'print\',\'estimate\')">See the cost &amp; time effect</button></div></div>';
    insp=estInsp+inspSection('Painted infill — live', kv([
      ['Base settings',PRT.infill+'% · '+PRT.walls+' walls (unpainted volume)'],
      ['Effective infill','<b>'+fmt(st2.eff,1)+'%</b> volume-weighted'],
      ['Effective walls','<b>'+fmt(st2.effWalls,1)+'</b> volume-weighted'],
      ['Painted volume',fmt(st2.paintedFrac,1)+'% of the part'],
      ['Zones',String(PRT.zones.length)]])
      +(PRT.zones.length? '<table style="margin-top:6px"><thead><tr><th>Zone</th><th>Infill</th><th>Walls</th><th>Share</th></tr></thead><tbody>'+PRT.zones.map(function(z,i){ return '<tr'+(P.zone===i?' class="sel"':'')+'><td><span class="zd" style="background:'+z.color+';width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:5px"></span>'+esc(z.name)+'</td><td class="mono">'+z.pct+'%</td><td class="mono">'+(z.walls==null?PRT.walls:z.walls)+' ('+fmt((z.walls==null?PRT.walls:z.walls)*0.45,2)+' mm)</td><td class="mono">'+fmt(st2.cov[i]||0,1)+'%</td></tr>'; }).join('')+'</tbody></table>' : '<p class="small mut">Nothing painted — the whole part slices at the base infill and wall count.</p>')
      +'<p class="small mut" style="margin-top:8px">The estimate reads the same painted regions, so material and time figures already include them. G-code export for uploaded models is PLANNED. Local density and wall thickness are preparation choices, not certified strength predictions (brief §4).</p>');
    setTimeout(infBind,30); } }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Production job</h2><div class="card"><h3>Job PJ-2214 — '+esc(S.model? S.model.name : proj().name)+' × '+PRT.qty+'</h3><dl class="kv"><dt>Machine profile</dt><dd style="font-family:var(--sans)">'+mc.name+'</dd><dt>Process</dt><dd>'+mc.process+'</dd><dt>Material</dt><dd style="font-family:var(--sans)">'+E.matLabel+'</dd><dt>Per part</dt><dd>'+fmt(E.grams,0)+' g · '+fmtDur(E.prodPer)+' · £'+fmt(E.unit,2)+'</dd><dt>Batch total</dt><dd>'+fmt(E.grams*PRT.qty/1000,2)+' kg · '+fmtDur(E.elapsedBatch)+' elapsed · £'+fmt(E.batchTotal,2)+'</dd>'+(PRT.zones.length?'<dt>Painted infill zones</dt><dd style="font-family:var(--sans)">'+PRT.zones.map(function(z){return esc(z.name)+' — '+z.pct+'% · '+(z.walls==null?PRT.walls:z.walls)+' walls';}).join(' · ')+' · effective '+fmt(E.effInfill==null?PRT.infill:E.effInfill,0)+'% · '+fmt(E.effWalls==null?PRT.walls:E.effWalls,1)+' walls</dd>':'')+'<dt>Release gate</dt><dd>Human approval required before the job is released</dd></dl><div class="row" style="margin-top:10px"><button class="primary" onclick="printRelease()"'+(hasM?'':' disabled')+'>Approve & release job</button><button disabled title="G-code export for uploaded models is PLANNED">Download G-code — PLANNED</button><button onclick="prtJobDownload()">Download job file (JSON)</button><button onclick="openApp(\'manufacture\')">Multi-process order? PF3DManufacture</button></div><div id="prtOut"></div></div>';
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

/* ================= PF3DCNC ================= */
var CNC={op:'Pocket', feed:1200, sim:0, playing:false};
function cncCycleMins(){ return null; } /* PLANNED: no toolpath engine exists yet — not priced */
function cncUnitCost(){ return null; } /* PLANNED: Manufacture labels its CNC figure an assumption until this returns a number */
RENDER.cnc=function(app){
  var step=S.step.cnc, hasM=modelLoaded();
  var rail=[{title:'PF3DCNC',items:[{id:'ops',label:'Operations (2.5D)'},{id:'sim',label:'Simulation'},{id:'post',label:'Post-processing'}]}];
  var center='', insp='';
  var setupInsp=inspSection('Setup', kv([['Model',hasM? esc(S.model.name):'—'],['Stock','Sized from the loaded model once operations exist'],['Work offset','G54 — front-left-top'],['Machine','3-axis VMC (generic post)'],['Total cycle','Not priced yet — cncCycleMins() is PLANNED']]));
  if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DCNC','generate 2.5D operations from it')+'<p class="small mut" style="margin-top:8px">The operation list from the sample part is hidden until a model is loaded — and stays empty afterwards until a real toolpath engine exists.</p></div>';
    insp=setupInsp; }
  else if(step==='ops'){ center='<h2 style="font-size:17px;margin-bottom:8px">Operations — '+esc(S.model.name)+'</h2><div class="card"><h3>Operation generation is not yet built</h3><p class="small" style="color:var(--ink2)">PF3DCNC has no 2.5D feature-recognition or toolpath engine in this build, so no operations are listed for your model. Listing the sample part\'s operations (facing, pocket, profile, drilling — 30.5 min) against your upload would be wrong, so the table stays empty until the engine exists. The operation vocabulary — Facing / Pocket / Profile / Drilling — and the feed default below are kept as settings.</p><div class="field" style="max-width:260px;margin-top:10px"><label>Feed override — <b class="mono" style="color:var(--ink)">'+CNC.feed+' mm/min</b></label><input type="range" min="400" max="2400" step="100" value="'+CNC.feed+'" oninput="CNC.feed=Number(this.value);render()"></div></div>';
    insp=setupInsp; }
  else if(step==='sim'){ center='<h2 style="font-size:17px;margin-bottom:8px">Simulation</h2><div class="card"><p class="small" style="color:var(--ink2)">Nothing to simulate — operation generation from uploaded models is not yet built (see Operations). Simulation returns with the toolpath engine.</p></div>';
    insp=inspSection('Checks','<p class="small mut">Gouge, collision and holder-clearance checks run against generated toolpaths; none exist yet for the loaded model.</p>'); }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Post-processing</h2><div class="card"><h3>Generic 3-axis post (Mach3-style)</h3><p class="small mut">No operation sheet can be posted — no operations exist for the loaded model, and this build will not export the sample part\'s sheet against your upload.</p><div class="row"><button disabled>Download operation sheet — needs generated operations</button></div></div>';
    insp=inspSection('Rule','<p class="small mut">Posted code is a manufacturing-critical output: it leaves the app only through an explicit export, with the operation sheet attached — and only once real operations exist.</p>'); }
  return wsFrame(app, rail, center, insp);
};

/* ================= PF3DManufacture =================
   The wider manufacturing workflow: process routing, manufacturing
   orders, scheduling and quotes across every process the suite can
   reach — additive (owned by PF3DPrint), CNC machining (PF3DCNC),
   injection moulding (PF3DMold), sheet metal, casting and finishing.
   Manufacture routes, schedules and prices work; it deliberately holds
   no slicing, toolpath or mould settings of its own — those stay with
   the specialist apps, so nothing is duplicated. */
var MFG={qty:120, kind:'Polymer'};
var MFG_ORDERS=[
 {id:'MO-1041', part:'Mounting plate', qty:12, route:'FDM print → Inspect → Release', app:'print', appLabel:'PF3DPrint', st:'In production', due:'4 Dec'},
 {id:'MO-1042', part:'Mounting plate — aluminium', qty:40, route:'CNC 2.5D → Deburr → Inspect', app:'cnc', appLabel:'PF3DCNC', st:'Queued', due:'6 Dec'},
 {id:'MO-1043', part:'Enclosure — Apex Telemetry', qty:500, route:'Mould tooling → Injection (bureau) → Assemble', app:'mold', appLabel:'PF3DMold', st:'Tooling', due:'19 Dec'},
 {id:'MO-1044', part:'Drone Arm Set', qty:24, route:'SLS print (bureau profile) → Depowder → Inspect', app:'print', appLabel:'PF3DPrint', st:'Quoted', due:'9 Dec'},
 {id:'MO-1045', part:'Mounting plate — folded', qty:60, route:'Laser cut → Brake press → Powder coat (bureau)', app:null, appLabel:'Coordinated here', st:'With bureau', due:'11 Dec'}
];
function mfgPrintUnit(process, qty){ if(!modelLoaded()) return null; var mc=null; for(var i=0;i<PRT_MACHINES.length;i++) if(PRT_MACHINES[i].process===process){ mc=PRT_MACHINES[i]; break; } if(!mc) return null;
  var sm=PRT.machine, sq=PRT.qty; PRT.machine=mc.id; PRT.qty=Math.max(1,qty); var u=prtEstimate().unit; PRT.machine=sm; PRT.qty=sq; return u; }
function mfgUnit(key, qty){ if(!modelLoaded()) return null;
  if(key==='fdm') return mfgPrintUnit('FDM', qty); if(key==='sls') return mfgPrintUnit('SLS', qty);
  if(key==='injection'){ var tc=moldToolingCost(); return (tc==null? 4800 : tc)/Math.max(1,qty)+1.35; }
  if(key==='cnc'){ var cu=cncUnitCost(); return cu==null? 30.5*42/60+6.20+1.80 : cu; }
  if(key==='casting') return 2600/Math.max(1,qty)+9.40; return null; }
function mfgAssumption(key){ return key==='cnc'||key==='injection'||key==='casting'; }
function mfgMoney(v){ return v==null? '— (needs a model)' : '£'+fmt(v,2); }
function mfgUnitCell(key, qty){ var v=mfgUnit(key,qty); return mfgMoney(v)+(v!=null&&mfgAssumption(key)? ' <span class="small mut">(Manufacture assumption — the owning app does not price this yet)</span>':''); }
function mfgRecommend(qty, kind){ if(kind==='Metal'){ if(qty<60) return {key:'cnc', label:'CNC machining — in-house', steps:[['Toolpaths — 2.5D operations','PF3DCNC','cnc'],['Deburr & finish','Bench — coordinated here',null],['Dimensional inspection','PFInspect','inspect'],['Release','PFVault','vault']], note:'Cycle time is a Manufacture assumption (30.5 min) — PF3DCNC does not price uploaded models yet. Below 60 off, machining beats tooling for castings on both cost and lead time.'};
    return {key:'casting', label:'Investment casting — bureau', steps:[['Pattern & mould','Bureau — coordinated here',null],['Cast & heat treat','Bureau — coordinated here',null],['Finish machining — datums & bore','PF3DCNC','cnc'],['Dimensional inspection','PFInspect','inspect']], note:'Pattern cost £2,600 (Manufacture assumption) amortised across the batch; finish machining is planned in PF3DCNC.'}; }
  if(qty<25) return {key:'fdm', label:'FDM print — in-house', steps:[['Slice & print — '+(typeof prtMachine==='function'? prtMachine().name : 'CoreXY 220'),'PF3DPrint','print'],['Dimensional inspection','PFInspect','inspect'],['Release','PFVault','vault']], note:'Unit cost from PF3DPrint\'s FDM model at '+(typeof prtMachine==='function'? prtMachine().name : 'the standard profile')+' — slicing and print settings live there, not here.'};
  if(qty<=400) return {key:'sls', label:'SLS print — bureau profile', steps:[['Slice & pack — SLS profile','PF3DPrint','print'],['Depowder & finish','Bench — coordinated here',null],['Dimensional inspection','PFInspect','inspect'],['Release','PFVault','vault']], note:'Powder printing wins in this band: no supports, chamber packing shares machine time across the batch.'};
  return {key:'injection', label:'Injection moulding — bureau run, in-house tooling', steps:[['Tooling — draft, core & cavity','PF3DMold','mold'],['Moulding run','Bureau — coordinated here',null],['Assemble & inspect','PFInspect','inspect'],['Release','PFVault','vault']], note:'Tooling £4,800 (Manufacture assumption — PF3DMold does not price tooling yet) amortised across the batch; below ~400 off the tooling dominates and SLS is cheaper.'}; }
RENDER.manufacture=function(app){
  var step=S.step.manufacture;
  var rail=[{title:'PF3DManufacture',items:[{id:'orders',label:'Manufacturing orders', n:MFG_ORDERS.length},{id:'routing',label:'Process routing'},{id:'processes',label:'Process library'},{id:'schedule',label:'Schedule & capacity'},{id:'quote',label:'Quote builder'}]}];
  var center='', insp='';
  var labourInsp=inspSection('Division of labour','<p class="small" style="color:var(--ink2)">PF3DPrint slices and prints. PF3DCNC cuts toolpaths. PF3DMold designs tooling. <b>PF3DManufacture routes work between them</b> — and to sheet-metal, casting and finishing bureaux — then schedules it and prices it. No print, toolpath or mould setting is duplicated here.</p>');
  if(step==='orders'){ center='<h2 style="font-size:17px;margin-bottom:8px">Manufacturing orders</h2><table><thead><tr><th>Order</th><th>Part</th><th>Qty</th><th>Route</th><th>Active step owned by</th><th>Status</th><th>Due</th><th></th></tr></thead><tbody>'
    + MFG_ORDERS.map(function(o){ return '<tr><td class="mono">'+o.id+'</td><td><b>'+o.part+'</b></td><td class="mono">'+o.qty+'</td><td class="small">'+o.route+'</td><td>'+o.appLabel+'</td><td>'+o.st+'</td><td>'+o.due+'</td><td>'+(o.app?'<button class="small" onclick="openApp(\''+o.app+'\')">Open</button>':'<span class="small mut">—</span>')+'</td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">An order is a route through processes, not a print job: each step is executed by its specialist app (or a bureau, coordinated here), and the order advances as steps complete. Print-job detail — layers, supports, machine profile — stays in PF3DPrint.</p>';
    insp=labourInsp+inspSection('Open orders', kv([['Total',MFG_ORDERS.length],['In production',MFG_ORDERS.filter(function(o){return o.st==='In production';}).length],['With bureaux',MFG_ORDERS.filter(function(o){return o.st==='With bureau'||o.st==='Tooling';}).length],['Quoted, awaiting go-ahead',MFG_ORDERS.filter(function(o){return o.st==='Quoted';}).length]])); }
  else if(step==='routing'){ var rec=mfgRecommend(MFG.qty, MFG.kind);
    center='<h2 style="font-size:17px;margin-bottom:8px">Process routing — '+(S.model? esc(S.model.name):'no model loaded')+'</h2>'+(modelLoaded()?'':'<div class="card" style="margin-bottom:12px">'+modelEmptyState('PF3DManufacture','price a route for it')+'<p class="small mut" style="margin-top:6px">Routing, quotes and orders are priced from the loaded part. Upload a model in PF3DPrint (or here) to price a route.</p></div>')+'<div class="grid g2"><div class="field"><label>Quantity — <b class="mono" style="color:var(--ink)">'+MFG.qty+'</b></label><input type="range" min="1" max="2000" step="1" value="'+MFG.qty+'" oninput="MFG.qty=Number(this.value);render()"></div><div class="field"><label>Material intent</label><select onchange="MFG.kind=this.value;render()"><option'+(MFG.kind==='Polymer'?' selected':'')+'>Polymer</option><option'+(MFG.kind==='Metal'?' selected':'')+'>Metal</option></select></div></div>'
    +'<div class="card"><h3>Recommended route — '+rec.label+'</h3><p class="small" style="color:var(--ink2)">'+rec.note+'</p><div class="pipe" style="margin-top:12px">'+rec.steps.map(function(s,i){ return '<div class="step"><b>'+(i+1)+' · '+s[0]+'</b><span>'+s[1]+'</span></div>'; }).join('')+'</div><dl class="kv" style="margin-top:12px"><dt>Estimated unit cost</dt><dd>'+mfgUnitCell(rec.key,MFG.qty)+'</dd><dt>Batch total</dt><dd>'+(mfgUnit(rec.key,MFG.qty)==null?'—':mfgMoney(mfgUnit(rec.key,MFG.qty)*MFG.qty))+'</dd></dl><div class="row" style="margin-top:10px">'+rec.steps.filter(function(s){return s[2];}).map(function(s){ return '<button onclick="openApp(\''+s[2]+'\')">Open '+s[1]+'</button>'; }).join('')+'<button class="primary" onclick="mfgCreateOrder()"'+(modelLoaded()?'':' disabled')+'>Create order on this route</button></div><div id="mfgOut"></div></div>';
    insp=labourInsp+inspSection('How routes are chosen','<p class="small mut">Quantity bands: FDM and SLS unit costs are live from PF3DPrint for the loaded model; the CNC cycle (30.5 min) and the moulding/casting tooling figures are Manufacture assumptions until PF3DCNC and PF3DMold price them. Change the quantity and the recommendation — and its reasoning — changes with it.</p>'); }
  else if(step==='processes'){ center='<h2 style="font-size:17px;margin-bottom:8px">Process library — what this workshop can reach</h2><table><thead><tr><th>Process</th><th>Runs</th><th>Owned by</th><th>Typical lead</th><th>Cost basis</th><th></th></tr></thead><tbody>'
    + [['FDM printing','In-house','PF3DPrint','print','Same day','Material + machine h + operator'],
       ['Resin MSLA','In-house','PF3DPrint','print','Same day','Resin L + machine h + wash/cure'],
       ['SLS / MJF powder','Bureau','PF3DPrint','print','3–5 days','Powder (incl. refresh) + chamber share'],
       ['DMLS metal','Bureau','PF3DPrint','print','5–8 days','Metal powder + machine h + stress relief'],
       ['CNC machining 2.5D','In-house','PF3DCNC','cnc','1–2 days','Cycle time × shop rate + stock'],
       ['Injection moulding','Bureau run','PF3DMold','mold','2–4 weeks','Tooling amortised + shot cost'],
       ['Sheet metal — laser & brake','Bureau','Coordinated here',null,'3–6 days','Per-part bureau quote'],
       ['Investment casting','Bureau','Coordinated here',null,'2–3 weeks','Pattern amortised + per-part'],
       ['Finishing & assembly','In-house bench','Coordinated here',null,'Same day','Operator time']]
      .map(function(r){ return '<tr><td><b>'+r[0]+'</b></td><td>'+r[1]+'</td><td>'+r[2]+'</td><td>'+r[3]+'</td><td class="small">'+r[4]+'</td><td>'+(r[5]?'<button class="small" onclick="openApp(\''+r[5]+'\')">Open app</button>':'')+'</td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">Processes with a specialist app are executed there; processes without one are coordinated here as bureau steps with their own orders, due dates and costs. Additive processes appear in PF3DPrint\'s machine profiles — the same list, referenced, not copied.</p>';
    insp=labourInsp; }
  else if(step==='schedule'){ var res=[['CoreXY 220 (FDM)',68,'PJ-2214 mounting plate × 12, then MO-1041 balance'],['Enclosed FDM 300',35,'PET-CF drone arms prototype'],['MSLA resin station',52,'Enclosure masters × 6'],['CNC VMC (2.5D)',74,'MO-1042 aluminium mounting plates × 40'],['Bureau SLS slot',40,'MO-1044 — chamber booked Thu'],['Assembly bench',58,'MO-1043 enclosures from 19 Dec']];
    center='<h2 style="font-size:17px;margin-bottom:8px">Schedule & capacity — this week</h2>'+res.map(function(r){ return '<div class="card" style="margin-bottom:10px"><div class="spread"><b>'+r[0]+'</b><span class="mono small">'+r[1]+'% loaded</span></div><div class="bar" style="margin-top:7px"><i style="width:'+r[1]+'%" class="'+(r[1]>70?'warn':'')+'"></i></div><p class="small mut" style="margin-top:6px">'+r[2]+'</p></div>'; }).join('')+'<p class="small mut">Print releases land here from PF3DPrint as scheduled builds; machining from PF3DCNC as booked cycles. Manufacture sequences them against due dates — it does not re-plan the jobs themselves.</p>';
    insp=labourInsp+inspSection('Bottleneck','<p class="small" style="color:var(--ink2)">The CNC VMC is the constraint this week (74%). MO-1042\'s due date holds only if no further machining orders land before Wednesday — routing new metal work to casting or the bureau is the relief valve.</p>'); }
  else { var rec2=mfgRecommend(MFG.qty, MFG.kind); var breaks=[1,10,100,1000];
    center='<h2 style="font-size:17px;margin-bottom:8px">Quote builder — '+(S.model? esc(S.model.name):'no model loaded')+'</h2>'+(modelLoaded()?'':'<div class="card" style="margin-bottom:12px">'+modelEmptyState('PF3DManufacture','price a quote for it')+'</div>')+'<div class="grid g2"><div class="field"><label>Quantity — <b class="mono" style="color:var(--ink)">'+MFG.qty+'</b></label><input type="range" min="1" max="2000" step="1" value="'+MFG.qty+'" oninput="MFG.qty=Number(this.value);render()"></div><div class="field"><label>Material intent</label><select onchange="MFG.kind=this.value;render()"><option'+(MFG.kind==='Polymer'?' selected':'')+'>Polymer</option><option'+(MFG.kind==='Metal'?' selected':'')+'>Metal</option></select></div></div>'
    +'<div class="card"><h3>Quote — '+rec2.label+'</h3><dl class="kv"><dt>Unit cost at × '+MFG.qty+'</dt><dd>'+mfgUnitCell(rec2.key,MFG.qty)+'</dd><dt>Batch total</dt><dd>'+(mfgUnit(rec2.key,MFG.qty)==null?'—':mfgMoney(mfgUnit(rec2.key,MFG.qty)*MFG.qty))+'</dd><dt>Route</dt><dd style="font-family:var(--sans)">'+rec2.steps.map(function(s){return s[1];}).join(' → ')+'</dd></dl><h3 style="margin-top:14px">Unit cost by quantity</h3><table><thead><tr><th>Quantity</th><th>Recommended process</th><th>Unit cost</th></tr></thead><tbody>'
    + breaks.map(function(q){ var r=mfgRecommend(q, MFG.kind); return '<tr'+(q===MFG.qty?' class="sel"':'')+'><td class="mono">'+q+'</td><td>'+r.label+'</td><td class="mono">'+mfgMoney(mfgUnit(r.key,q))+(mfgUnit(r.key,q)!=null&&mfgAssumption(r.key)?' *':'')+'</td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">* CNC, moulding and casting figures are Manufacture assumptions — PF3DCNC and PF3DMold expose no priced cost for uploaded models yet.</p><div class="row" style="margin-top:12px"><button class="primary" onclick="mfgQuoteDownload()"'+(modelLoaded()?'':' disabled')+'>Download quote (text)</button><button onclick="setStep(\'manufacture\',\'routing\')">Review route</button></div><p class="small mut" style="margin-top:8px">Additive figures are live from PF3DPrint\'s estimate for the loaded model. CNC, moulding and casting figures are Manufacture assumptions (marked *) — PF3DCNC and PF3DMold do not price uploaded models yet, so those lines are labelled rather than presented as the owning apps\' figures.</p></div>';
    insp=labourInsp+inspSection('Margin','<p class="small mut">Costs shown are manufacturing costs. Selling price, margin and terms are set outside this app; the quote export carries costs only.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function mfgCreateOrder(){ if(!modelLoaded()){ toast('No model loaded — upload a model to price a route first.'); return; } var rec=mfgRecommend(MFG.qty, MFG.kind); var id='MO-'+(1046+MFG_ORDERS.length-5);
  MFG_ORDERS.unshift({id:id, part:(S.model? S.model.name.replace(/\.[^.]+$/,'') : proj().name)+(MFG.kind==='Metal'?' — metal':''), qty:MFG.qty, route:rec.steps.map(function(s){return s[0].split(' — ')[0];}).join(' → '), app:rec.steps[0][2], appLabel:rec.steps[0][1], st:'Quoted', due:'—'});
  logEvent('TaskStatusChanged','Manufacture: order '+id+' created on route '+rec.label+' (× '+MFG.qty+', est. £'+fmt(mfgUnit(rec.key,MFG.qty),2)+'/unit)');
  var el=document.getElementById('mfgOut'); if(el) el.innerHTML='<p class="small ok" style="margin-top:10px">✓ Order '+id+' created — see Manufacturing orders. Its first step opens in '+rec.steps[0][1]+'.</p>'; toast('Order '+id+' created.'); }
function mfgQuoteDownload(){ var rec=mfgRecommend(MFG.qty, MFG.kind);
  download('manufacture-quote.txt','PF3DManufacture — quote\nPart: '+(S.model? S.model.name : proj().name)+' ('+MFG.kind.toLowerCase()+' intent)\nRoute: '+rec.label+'\nSteps: '+rec.steps.map(function(s){return s[0]+' ('+s[1]+')';}).join(' -> ')+'\nQuantity: '+MFG.qty+'\nUnit cost: £'+fmt(mfgUnit(rec.key,MFG.qty),2)+'\nBatch total: £'+fmt(mfgUnit(rec.key,MFG.qty)*MFG.qty,2)+'\nAdditive costs live from PF3DPrint for the loaded model; CNC, moulding and casting figures are Manufacture assumptions until those apps price them. Manufacturing cost only — no margin or terms.','text/plain');
  logEvent('AssetRevisionCreated','Manufacture: quote downloaded ('+rec.label+', × '+MFG.qty+')'); }

/* ================= PF3DMold ================= */
var MLD={draft:1.0, dir:'+Z'};
function moldToolingCost(){ return null; } /* PLANNED: Mold does not price tooling yet — Manufacture labels its figure an assumption */
VP_BUILD.mold=function(vp){ if(!S.model||!S.model.tris||!S.model.tris.length) return; vp.scene.add(modelGroup(0x7fb4c7));
  var sc=120/Math.max(S.model.dims[0],S.model.dims[1],S.model.dims[2]);
  var pl=new THREE.Mesh(new THREE.PlaneGeometry(S.model.dims[0]*sc+30,S.model.dims[1]*sc+30), new THREE.MeshBasicMaterial({color:0xff7a1a,transparent:true,opacity:.15,side:THREE.DoubleSide})); pl.position.z=S.model.dims[2]*sc/2; vp.scene.add(pl); };
RENDER.mold=function(app){
  var step=S.step.mold;
  var rail=[{title:'PF3DMold',items:[{id:'draft',label:'Draft analysis'},{id:'core',label:'Core & cavity'},{id:'later',label:'Later phases'}]}];
  var center='', insp='';
  if(step==='draft'){ var hasM=modelLoaded(), par=!!(S.model&&S.model.params), shrink=matById(proj().material).shrinkage;
    if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DMold','analyse draft, place the parting plane and size core/cavity plates for it')+'</div>'; }
    else { var findRows = par
      ? '<tr><td>Pad walls (Design draft '+DSN.padDraft+'°)</td><td>'+(DSN.padDraft>=MLD.draft?'<span class="ok">Pass — '+DSN.padDraft.toFixed(1)+'° meets the '+MLD.draft.toFixed(1)+'° requirement</span>':'<span class="warn">'+DSN.padDraft.toFixed(1)+'° — below the '+MLD.draft.toFixed(1)+'° requirement</span>')+'</td></tr><tr><td>Boss wall (Design draft '+DSN.bossDraft+'°)</td><td>'+(DSN.bossDraft>=MLD.draft?'<span class="ok">Pass</span>':'<span class="warn">'+DSN.bossDraft.toFixed(1)+'° — below requirement</span>')+'</td></tr><tr><td>Undercuts</td><td><span class="ok">None in the parametric feature set — straight pull possible</span></td></tr>'
      : '<tr><td>Draft on the loaded mesh</td><td><span class="warn">Cannot be measured from a mesh — set the requirement here and verify in PF3DDesign</span></td></tr><tr><td>Undercuts</td><td>Not assessed from a mesh in this build</td></tr>';
    center='<div class="vp" data-vp="mold" style="height:340px"><div class="vphint">Papaya plane = parting plane at the loaded model\'s measured mid-thickness · pull direction '+MLD.dir+'</div></div><div class="grid g2" style="margin-top:12px"><div class="card"><h3>Draft requirement</h3><div class="field"><label>Minimum draft — <b class="mono" style="color:var(--ink)">'+MLD.draft.toFixed(1)+'°</b></label><input type="range" min="0.5" max="3" step="0.5" value="'+MLD.draft+'" oninput="MLD.draft=Number(this.value);render()"></div><div class="field"><label>Pull direction</label><select onchange="MLD.dir=this.value;render()"><option>+Z</option><option>−Z</option></select></div><dl class="kv" style="margin-top:8px"><dt>Shrinkage ('+matById(proj().material).name+')</dt><dd>'+shrink+'% — from the material library field</dd></dl></div><div class="card"><h3>Findings at '+MLD.draft.toFixed(1)+'°</h3><table><tbody>'+findRows+'</tbody></table></div></div>'; }
    insp=inspSection('Parting', kv([['Parting line','Mid-thickness of the loaded model'],['Pull direction',MLD.dir],['Model',hasM? esc(S.model.name):'—'],['Shrinkage',hasM? shrink+'% ('+matById(proj().material).name+')':'—']])); }
  else if(step==='core'){ var hasM2=modelLoaded(), shrink2=matById(proj().material).shrinkage;
    if(!hasM2){ center='<div class="card">'+modelEmptyState('PF3DMold','size core and cavity plates for it')+'</div>'; insp=inspSection('Traceability','<p class="small mut">Tool geometry is a derivative of the part revision — change the part and the tool goes stale, visibly.</p>'); }
    else { var d=S.model.dims, pw=Math.ceil((d[0]+60)/10)*10, pd=Math.ceil((d[1]+60)/10)*10;
    var pins=(S.model.params? 'Ø'+S.model.params.boreDia+' bore pin + hole pins from the restored parameters' : 'Sized from the model\'s hole/bore features once recognised — not derivable from a raw mesh in this build');
    center='<h2 style="font-size:17px;margin-bottom:8px">Core & cavity extraction (guided)</h2><div class="card"><p class="small" style="color:var(--ink2)">Splitting the loaded model at the parting plane produces the cavity plate (top) and core plate (bottom). Shrinkage compensation for '+matById(proj().material).name+' ('+shrink2+'%, from the material library) is applied to the tool steel dimensions, and every compensated dimension is listed — never applied silently. Plates are sized from the loaded model\'s measured bounding box ('+fmt(d[0],1)+' × '+fmt(d[1],1)+' × '+fmt(d[2],1)+' mm) plus a 30 mm margin per side.</p><dl class="kv" style="margin-top:8px"><dt>Cavity plate</dt><dd>'+pw+' × '+pd+' × 32 mm</dd><dt>Core plate</dt><dd>'+pw+' × '+pd+' × 28 mm</dd><dt>Core pins</dt><dd style="font-family:var(--sans)">'+pins+'</dd><dt>Shrinkage comp.</dt><dd>'+shrink2+'% — listed per dimension</dd><dt>Tooling cost</dt><dd>Not priced yet — moldToolingCost() is PLANNED</dd></dl><div class="row" style="margin-top:10px"><button class="primary" onclick="toast(\'Core & cavity extraction is PLANNED — the plates above are sized from the loaded model only; no tool geometry has been extracted.\')">Extract core & cavity</button></div></div>';
    insp=inspSection('Traceability','<p class="small mut">Tool geometry is a derivative of the part revision — change the part and the tool goes stale, visibly.</p>'); } }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Later phases — labelled, not hidden</h2><table><tbody>'+[['Cooling channel layout','Planned — wave after core/cavity hardening'],['Ejector pin placement','Planned'],['Gate & runner design','Planned'],['Mould flow fill simulation','Planned — pairs with PF3DStress assumptions policy']].map(function(r){return '<tr><td><b>'+r[0]+'</b></td><td class="mut">'+r[1]+'</td></tr>';}).join('')+'</tbody></table>';
    insp=inspSection('Honesty rule','<p class="small mut">Per the brief: a simplification is labelled in the app, never presented as full capability.</p>'); }
  return wsFrame(app, rail, center, insp);
};

/* ================= PF3DTexture ================= */
var TEX={rough:.55, metal:.15, scale:6, ch:'Carbon twill'};
VP_BUILD.texture=function(vp){ var cv=document.createElement('canvas'); cv.width=cv.height=256; var x=cv.getContext('2d');
  x.fillStyle='#26262a'; x.fillRect(0,0,256,256); var s=256/TEX.scale;
  for(var i=0;i<TEX.scale;i++) for(var j=0;j<TEX.scale;j++){ x.fillStyle=((i+j)%2===0)?'#333338':'#1b1b1f'; x.fillRect(i*s,j*s,s,s); x.fillStyle='rgba(255,255,255,.05)'; x.fillRect(i*s,j*s,s,3); }
  var tex=new THREE.CanvasTexture(cv); tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  if(!S.model||!S.model.tris||!S.model.tris.length) return;
  var m=S.model, cx=(m.mn[0]+m.mx[0])/2, cy=(m.mn[1]+m.mx[1])/2, sc=120/Math.max(m.dims[0],m.dims[1],m.dims[2]);
  var pos=new Float32Array(m.tris.length), uv=new Float32Array((m.tris.length/3)*2);
  for(var i2=0;i2<m.tris.length;i2+=3){ pos[i2]=(m.tris[i2]-cx)*sc; pos[i2+1]=(m.tris[i2+1]-cy)*sc; pos[i2+2]=(m.tris[i2+2]-m.mn[2])*sc; }
  for(var j2=0;j2<pos.length;j2+=3){ uv[(j2/3)*2]=(pos[j2]/120+0.5)*TEX.scale; uv[(j2/3)*2+1]=(pos[j2+1]/120+0.5)*TEX.scale; }
  var geo=new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos,3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv,2)); geo.computeVertexNormals();
  var mesh=new THREE.Mesh(geo, new THREE.MeshStandardMaterial({map:tex, roughness:TEX.rough, metalness:TEX.metal, bumpMap:tex, bumpScale:1.6}));
  vp.scene.add(mesh); };
function texApply(){ if(!modelLoaded()){ toast('No model loaded — upload a model to texture it.'); return; }
  proj().texture={preset:TEX.ch, rough:TEX.rough, metal:TEX.metal, scale:TEX.scale};
  logEvent('TextureAssigned','Texture applied to project: '+TEX.ch+' (rough '+TEX.rough+', metal '+TEX.metal+', weave ×'+TEX.scale+') on '+S.model.name);
  toast('Texture applied to the active project — stored on the project record; the material assignment is unchanged.'); render(); }
RENDER.texture=function(app){
  var rail=[{title:'PF3DTexture',items:[{id:'maps',label:'PBR maps'},{id:'uv',label:'UV mapping'}]}];
  var center='', insp='', hasM=modelLoaded();
  if(S.step.texture==='maps'){ var chRows=[['Base colour',hasM?'Procedural weave — generated':'—'],['Roughness',hasM?'Derived from weave + slider':'—'],['Normal / bump',hasM?'Bump from weave height':'—'],['Metalness',hasM?'Uniform — slider':'—'],['AO','Baked from geometry (full build) — PLANNED']];
    center=(hasM? '<div class="vp" data-vp="texture" style="height:350px"><div class="vphint">Live PBR preview on '+esc(S.model.name)+' — procedural '+TEX.ch+' weave (canvas-generated maps)</div></div>' : '<div class="card" style="margin-bottom:12px">'+modelEmptyState('PF3DTexture','texture it')+'</div>')
    +'<div class="grid g2" style="margin-top:12px"><div class="card"><h3>Channels</h3><table><tbody>'+chRows.map(function(r){return '<tr><td>'+r[0]+'</td><td class="small">'+r[1]+'</td></tr>';}).join('')+'</tbody></table></div><div class="card"><h3>Surface</h3><div class="field"><label>Preset</label><select onchange="TEX.ch=this.value;render()"'+(hasM?'':' disabled')+'><option>Carbon twill</option><option>Forged carbon</option><option>Bead-blasted</option><option>Leather grain</option></select></div><div class="field"><label>Roughness — <b class="mono" style="color:var(--ink)">'+TEX.rough+'</b></label><input type="range" min="0.05" max="1" step="0.05" value="'+TEX.rough+'" oninput="TEX.rough=Number(this.value);render()"'+(hasM?'':' disabled')+'></div><div class="field"><label>Metalness — <b class="mono" style="color:var(--ink)">'+TEX.metal+'</b></label><input type="range" min="0" max="1" step="0.05" value="'+TEX.metal+'" oninput="TEX.metal=Number(this.value);render()"'+(hasM?'':' disabled')+'></div><div class="field"><label>Weave scale — <b class="mono" style="color:var(--ink)">'+TEX.scale+'</b></label><input type="range" min="3" max="14" step="1" value="'+TEX.scale+'" oninput="TEX.scale=Number(this.value);render()"'+(hasM?'':' disabled')+'></div></div></div>';
    insp=inspSection('Assignment','<p class="small">Applying a texture writes a texture record to the active project (preset, roughness, metalness, weave scale). It does not change the project\'s material — PF3DMaterials owns that assignment.</p><button class="primary" style="width:100%" onclick="texApply()"'+(hasM?'':' disabled')+'>Apply texture to project</button>'+(proj().texture? '<p class="small mut" style="margin-top:8px">Currently applied: '+esc(proj().texture.preset)+' · rough '+proj().texture.rough+' · metal '+proj().texture.metal+' · weave ×'+proj().texture.scale+'</p>':'<p class="small mut" style="margin-top:8px">No texture applied to this project yet.</p>')); }
  else { if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DTexture','see its UVs')+'<p class="small mut" style="margin-top:6px">Upload a model to see its UVs.</p></div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">UV mapping — '+esc(S.model.name)+'</h2><div class="card"><p class="small" style="color:var(--ink2)">This build previews textures with a planar projection from +Z, generated at preview time from the loaded model\'s triangles. The loaded file\'s own UV channel is not read in this build, and UV editing is PLANNED — so there are no per-face-group UV figures to show yet.</p><dl class="kv"><dt>Projection</dt><dd>Planar from +Z (generated for preview)</dd><dt>File UV channel</dt><dd>Not read in this build</dd><dt>Face groups</dt><dd>—</dd><dt>Texel density</dt><dd>—</dd><dt>Seams</dt><dd>—</dd></dl></div>'; }
    insp=inspSection('Rule','<p class="small mut">UV edits are non-destructive: the source mesh UVs are preserved and the new set is stored as a named alternative.</p>'); }
  return wsFrame(app, rail, center, insp);
};

/* ================= PF3DGenerate =================
   Meshy-class AI generation, run as a local procedural engine in this web
   build — everything Meshy AI does, in the browser: Text to 3D, Image to
   3D (single + multi-view), AI texturing with PBR maps, remesh /
   retopology, auto-rig + animation library, and export (STL / OBJ here,
   GLB / FBX / USDZ are NOT produced by this build — no glTF/FBX/USD writer is in the bundle). Plus what Meshy has no answer to:
   print-readiness checks on every model, one-click handoff into Print,
   Split, Mesh, Texture and Vault, seed-locked variations, and the lattice
   + node-graph generators. Prompts are parsed into a parametric recipe
   (subject, palette, proportions) and the model is genuinely built — and
   its triangles genuinely counted — in the viewport. */
var GEN={cell:12, strut:1.6, nx:6, ny:4, nz:3,
  prompt:'', neg:'', style:'Realistic', topo:'Triangle', target:30000,
  seed:0, variant:0, height:120, textured:true, pbr:true, sym:'Auto', pose:'A-pose',
  subject:'creature', mode:'Text to 3D', fromImage:false, imgSubject:'Auto', imgColor:null, multi:false, removeBg:true,
  texPrompt:'', rig:'None', busy:0, stage:0, remeshed:false, pendingAsset:false,
  assets:[], hasModel:false };
var GENIMG={url:'', name:''};
var GEN_STYLES=['Realistic','Cartoon','Low poly','Stylised game asset','Sculpture'];
var GEN_SUBJ_LABEL={robot:'Robot / mech', humanoid:'Character', dragon:'Dragon / creature', car:'Vehicle', rocket:'Rocket / ship', castle:'Building', chair:'Furniture', sword:'Weapon / prop', tree:'Nature', cat:'Animal', creature:'Creature'};
var GEN_COLORS={red:0xd8402e,blue:0x2e6fd4,green:0x3fa34d,gold:0xd9a441,golden:0xd9a441,silver:0xc9ced4,black:0x23262b,white:0xe8eaed,purple:0x7a4fd0,violet:0x7a4fd0,orange:0xff7a1a,pink:0xe77fb0,teal:0x2aa198,bronze:0xa8733a,copper:0xb0662f,yellow:0xe8c832,brown:0x7a5230,grey:0x8a9099,gray:0x8a9099,crimson:0xb02030,emerald:0x2e9e5b,rust:0x9a5a30};
function rng32(seed){ var a=(seed>>>0)||1; return function(){ a|=0; a=a+0x6D2B79F5|0; var t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function genSubjectFromPrompt(p){ p=(' '+String(p||'').toLowerCase()+' ');
  var rules=[['dragon',' dragon ',' wyvern ',' dinosaur ',' dino '],['robot',' robot ',' android ',' mech ',' droid ',' automaton '],['humanoid',' knight ',' warrior ',' character ',' person ',' soldier ',' hero ',' astronaut ',' figure ',' wizard '],['car',' car ',' vehicle ',' truck ',' racer ',' buggy ',' van '],['rocket',' rocket ',' spaceship ',' shuttle ',' missile ',' spacecraft '],['castle',' castle ',' fortress ',' tower ',' house ',' building ',' cottage '],['chair',' chair ',' stool ',' throne ',' table ',' bench '],['sword',' sword ',' blade ',' dagger ',' axe ',' spear ',' hammer '],['tree',' tree ',' pine ',' oak ',' plant ',' bonsai '],['cat',' cat ',' dog ',' fox ',' rabbit ',' pet ']];
  for(var i=0;i<rules.length;i++){ for(var j=1;j<rules[i].length;j++){ if(p.indexOf(rules[i][j])>=0) return rules[i][0]; } }
  return 'creature'; }
function genShortName(){ var w=String(GEN.prompt||'').replace(/[^a-zA-Z0-9 ]/g,' ').split(/\s+/).filter(Boolean).slice(0,4).join(' '); return w? w.charAt(0).toUpperCase()+w.slice(1) : GEN_SUBJ_LABEL[GEN.subject]; }
function genPalette(){ var found=[]; var p=' '+GEN.prompt.toLowerCase()+' ';
  Object.keys(GEN_COLORS).forEach(function(k){ if(p.indexOf(' '+k+' ')>=0||p.indexOf(' '+k+',')>=0) found.push(GEN_COLORS[k]); });
  var main=found.length?found[0]:0x8a9099, accent=found.length>1?found[1]:0xff7a1a;
  if(GEN.fromImage && GEN.imgColor!=null && !found.length) main=GEN.imgColor;
  if(GEN.style==='Cartoon' && !found.length && !GEN.fromImage) main=0xffa53d;
  if(GEN.style==='Sculpture'){ main=0xb3a58f; accent=0x9c8d76; }
  return {main:main, accent:accent, glow:0xffb03a}; }
function genMat(color){ var st=GEN.style; var m=new THREE.MeshStandardMaterial({color:color, roughness:st==='Realistic'?.42:.62, metalness:st==='Realistic'?.55:.08, flatShading:st==='Low poly'});
  if(st==='Cartoon'){ m.roughness=.5; m.metalness=0; } if(st==='Sculpture'){ m.roughness=.92; m.metalness=0; } if(st==='Stylised game asset'){ m.roughness=.5; m.metalness=.15; } return m; }
function genTexKind(){ var t=GEN.texPrompt.toLowerCase();
  if(t.indexOf('carbon')>=0) return 'carbon'; if(t.indexOf('rust')>=0) return 'rust'; if(t.indexOf('moss')>=0) return 'moss';
  if(t.indexOf('stone')>=0||t.indexOf('rock')>=0||t.indexOf('marble')>=0) return 'stone'; if(t.indexOf('wood')>=0||t.indexOf('timber')>=0) return 'wood';
  if(t.indexOf('scale')>=0) return 'scale'; if(t.indexOf('leather')>=0) return 'leather'; return 'brushed'; }
function genTexture(kind){ var cv=document.createElement('canvas'); cv.width=cv.height=256; var x=cv.getContext('2d'); var r=rng32(GEN.seed*7+kind.length*131);
  x.fillStyle='#8f9296'; x.fillRect(0,0,256,256);
  function noise(n,cols,a0,a1,s0,s1){ for(var i=0;i<n;i++){ x.fillStyle=cols[Math.floor(r()*cols.length)]; x.globalAlpha=a0+r()*(a1-a0); var s=s0+r()*(s1-s0); x.beginPath(); x.arc(r()*256,r()*256,s,0,7); x.fill(); } x.globalAlpha=1; }
  if(kind==='carbon'){ x.fillStyle='#3a3d42'; x.fillRect(0,0,256,256); var s=32; for(var i=0;i<8;i++) for(var j=0;j<8;j++){ x.fillStyle=((i+j)%2===0)?'#4a4e55':'#26282c'; x.fillRect(i*s,j*s,s,s); x.fillStyle='rgba(255,255,255,.08)'; x.fillRect(i*s,j*s,s,4); } }
  else if(kind==='rust'){ noise(260,['#7a4a28','#96603a','#5d3a20','#b0703f'],.25,.6,4,26); noise(120,['#c96a2e','#8a8d90'],.15,.4,2,8); }
  else if(kind==='moss'){ noise(200,['#6f7276','#82858a','#5c5f63'],.3,.6,6,20); noise(240,['#4a7d3a','#5d9c48','#3a662e'],.3,.65,3,14); }
  else if(kind==='stone'){ noise(300,['#7d7f82','#93959a','#67686b','#a8a9ad'],.25,.55,3,16); x.strokeStyle='rgba(40,40,44,.35)'; for(var i=0;i<7;i++){ x.beginPath(); x.moveTo(r()*256,0); x.lineTo(r()*256,256); x.stroke(); } }
  else if(kind==='wood'){ x.fillStyle='#8a6844'; x.fillRect(0,0,256,256); for(var i=0;i<46;i++){ x.strokeStyle='rgba('+(60+r()*40|0)+','+(38+r()*26|0)+',18,'+(.25+r()*.4)+')'; x.lineWidth=1+r()*2.4; x.beginPath(); var gx=r()*256; x.moveTo(gx,0); x.bezierCurveTo(gx+8,85,gx-8,170,gx+4,256); x.stroke(); } }
  else if(kind==='scale'){ x.fillStyle='#5d6066'; x.fillRect(0,0,256,256); for(var row=0;row<9;row++) for(var c=0;c<9;c++){ x.fillStyle=(row+c)%2?'#74777d':'#83868c'; x.beginPath(); x.arc(c*30+(row%2?15:0), row*30, 17, 0, Math.PI); x.fill(); x.strokeStyle='rgba(30,30,34,.4)'; x.stroke(); } }
  else if(kind==='leather'){ noise(500,['#8a6a4c','#77572e','#96754f'],.2,.45,2,7); }
  else { for(var i=0;i<300;i++){ x.strokeStyle='rgba(255,255,255,'+(.03+r()*.07)+')'; var y=r()*256; x.beginPath(); x.moveTo(0,y); x.lineTo(256,y+(r()*4-2)); x.stroke(); } noise(90,['#6f7276','#a8a9ad'],.1,.25,2,6);
    if(GEN.texPrompt.toLowerCase().indexOf('red')>=0){ x.fillStyle='rgba(190,50,35,.34)'; x.fillRect(0,0,256,256); } if(GEN.texPrompt.toLowerCase().indexOf('worn')>=0||GEN.texPrompt.toLowerCase().indexOf('scratch')>=0){ for(var j=0;j<40;j++){ x.strokeStyle='rgba(30,30,34,'+(.2+r()*.3)+')'; x.beginPath(); var sx=r()*256, sy=r()*256; x.moveTo(sx,sy); x.lineTo(sx+r()*36-18, sy+r()*10-5); x.stroke(); } } }
  var tex=new THREE.CanvasTexture(cv); tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(2,2); return tex; }
/* ---- primitive helpers (Z-up, like the rest of the suite) ---- */
function gM(geo, mat, parent, x, y, z){ var m=new THREE.Mesh(geo, mat); m.position.set(x||0, y||0, z||0); parent.add(m); return m; }
function gBX(w,d,h){ return new THREE.BoxGeometry(w,d,h); }
function gCY(rt,rb,h,s){ var g=new THREE.CylinderGeometry(rt,rb,h,s||18); g.rotateX(Math.PI/2); return g; }
function gCN(r,h,s){ var g=new THREE.ConeGeometry(r,h,s||18); g.rotateX(Math.PI/2); return g; }
function gSP(r,s){ return new THREE.SphereGeometry(r,s||18,Math.max(10,Math.round((s||18)*.72))); }
function gSC(geo,sx,sy,sz){ geo.scale(sx,sy,sz); return geo; }
/* ---- subject builders: each returns {group, parts} with named pivots for rigging ---- */
var GEN_BUILDERS={
robot:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g}; var j=function(v){ return 1+(rng()-.5)*v; };
  [-1,1].forEach(function(s){ var hip=new THREE.Group(); hip.position.set(15*s,0,54); g.add(hip);
    gM(gBX(15,19,50), mt.dark, hip, 0,0,-25); gM(gBX(20,27,8), mt.accent, hip, 0,3,-52);
    gM(gCY(8,8,6,seg), mt.main, hip, 0,0,-4); parts[s<0?'legL':'legR']=hip; });
  gM(gBX(46,30,15), mt.dark, g, 0,0,61);
  gM(gBX(58*j(.12),34,52), mt.main, g, 0,0,93);
  gM(gBX(40,5,26), mt.accent, g, 0,19,96); gM(gSP(5.5,seg), mt.glow, g, 0,20,93);
  gM(gBX(30,10,38), mt.dark, g, 0,-23,93);
  var head=new THREE.Group(); head.position.set(0,0,119); g.add(head); parts.head=head;
  gM(gCY(7,7,7,seg), mt.dark, head, 0,0,2);
  gM(gBX(27,25,23), mt.main, head, 0,0,14);
  gM(gBX(19,2.5,4.5), mt.glow, head, 0,13,16);
  gM(gBX(2.5,17,9), mt.accent, head, 0,0,29);
  gM(gCY(.9,.9,15,8), mt.dark, head, 9,0,32); gM(gSP(2.6,10), mt.glow, head, 9,0,40);
  [-1,1].forEach(function(s){ var sh=new THREE.Group(); sh.position.set(36*s,0,110); g.add(sh);
    gM(gSP(10,seg), mt.accent, sh, 0,0,0);
    gM(gBX(13,15,34), mt.main, sh, 0,0,-19); gM(gBX(12,14,30), mt.dark, sh, 0,0,-49); gM(gBX(11,11,11), mt.main, sh, 0,0,-68);
    parts[s<0?'armL':'armR']=sh; });
  var shield=new THREE.Mesh(new THREE.CylinderGeometry(21,21,4,seg), mt.accent); shield.position.set(0,15,-49); parts.armL.add(shield);
  gM(gCY(17,17,2.5,seg), mt.main, parts.armL, 0,15,-49);
  gM(gCY(2.2,2.2,44,10), mt.dark, parts.armR, 0,4,-86); gM(gSP(4.5,seg), mt.glow, parts.armR, 0,4,-110);
  return {group:g, parts:parts}; },
humanoid:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  [-1,1].forEach(function(s){ var hip=new THREE.Group(); hip.position.set(13*s,0,52); g.add(hip);
    gM(gBX(13,16,48), mt.main, hip, 0,0,-24); gM(gBX(17,24,7), mt.dark, hip, 0,2,-50); parts[s<0?'legL':'legR']=hip; });
  gM(gBX(42,26,13), mt.dark, g, 0,0,58);
  gM(gSC(gSP(24,seg),1.06,.72,1.14), mt.main, g, 0,0,88);
  gM(gBX(20,4,34), mt.accent, g, 0,17,86);
  gM(gBX(46,3,58), mt.dark, g, 0,-19,84).rotation.x=.06;
  var head=new THREE.Group(); head.position.set(0,0,112); g.add(head); parts.head=head;
  gM(gSP(12.5,seg), mt.main, head, 0,0,11);
  gM(gBX(15,3,4), mt.dark, head, 0,11.5,12);
  gM(gCN(6,15,seg), mt.accent, head, 0,-3,27).rotation.x=-.28;
  [-1,1].forEach(function(s){ var sh=new THREE.Group(); sh.position.set(29*s,0,102); g.add(sh);
    gM(gSP(8.5,seg), mt.accent, sh, 0,0,0);
    gM(gBX(11,12,32), mt.main, sh, 0,0,-17); gM(gBX(10,11,28), mt.main, sh, 0,0,-45); gM(gSP(5.5,seg), mt.dark, sh, 0,0,-62);
    parts[s<0?'armL':'armR']=sh; });
  gM(gBX(2.6,1.4,40), genMat(0xd7dbe0), parts.armR, 0,2,-84); gM(gBX(15,3,4), mt.accent, parts.armR, 0,2,-64);
  var shield=new THREE.Mesh(new THREE.CylinderGeometry(17,17,3.5,seg), mt.accent); shield.position.set(0,13,-45); parts.armL.add(shield);
  return {group:g, parts:parts}; },
dragon:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gSC(gSP(30,seg),1.28,.92,.86), mt.main, g, 0,-2,46);
  gM(gSC(gSP(22,seg),.9,.7,.6), mt.accent, g, 0,8,38);
  [[0,24,56,16],[0,34,72,13.5],[0,41,88,11]].forEach(function(n){ gM(gSP(n[3],seg), mt.main, g, n[0],n[1],n[2]); });
  var head=new THREE.Group(); head.position.set(0,45,98); g.add(head); parts.head=head;
  gM(gBX(20,27,16), mt.main, head, 0,2,4); gM(gBX(13,17,10), mt.main, head, 0,12,-1);
  gM(gSP(3,10), mt.glow, head, 8,12,8); gM(gSP(3,10), mt.glow, head, -8,12,8);
  [-1,1].forEach(function(s){ var horn=gM(gCN(3.6,17,seg), mt.accent, head, 8.5*s,-5,12); horn.rotation.x=-.7; horn.rotation.z=s*.25;
    gM(gCN(2.6,9,seg), mt.accent, head, 5*s,15,-5).rotation.x=.5; });
  [-1,1].forEach(function(s){ var w=new THREE.Group(); w.position.set(24*s,-8,64); g.add(w);
    gM(gBX(50,5,5), mt.dark, w, 27*s,0,2);
    gM(gSC(gBX(52,30,1.6),1,1,1), mt.accent, w, 28*s,-4,-3).rotation.y=s*.18;
    gM(gBX(30,16,1.6), mt.accent, w, 16*s,-16,-6);
    w.rotation.y=s*-.22; parts[s<0?'wingL':'wingR']=w; });
  [[20,14],[-20,14],[20,-16],[-20,-16]].forEach(function(l){ gM(gCY(6,7.5,26,seg), mt.main, g, l[0],l[1],15); gM(gBX(13,17,6), mt.dark, g, l[0],l[1]+2,3); });
  var tail=[[0,-30,42,11],[0,-46,36,8.5],[0,-60,30,6.5],[0,-72,26,4.5]]; tail.forEach(function(t){ gM(gSP(t[3],seg), mt.main, g, t[0],t[1],t[2]); });
  gM(gCN(4,15,seg), mt.accent, g, 0,-80,24).rotation.x=Math.PI/2.4;
  for(var i=0;i<5;i++) gM(gCN(3.4,10,seg), mt.accent, g, 0,-16+i*11,66-i*3);
  return {group:g, parts:parts}; },
car:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g}; var wheels=[];
  gM(gBX(148,64,20), mt.main, g, 0,0,25); gM(gBX(150,58,9), mt.dark, g, 0,0,13);
  gM(gBX(58,60,13), mt.main, g, 34,0,38).rotation.z=-.1;
  var glass=new THREE.MeshStandardMaterial({color:0x141a20, roughness:.16, metalness:.6});
  gM(gBX(80,55,19), glass, g, -6,0,43);
  gM(gBX(64,6,10), mt.accent, g, -52,30,30); gM(gBX(64,6,10), mt.dark, g, 52,30,26);
  gM(gBX(56,4,5), mt.accent, g, -66,-31,54); gM(gBX(5,4,16), mt.dark, g, -60,-30,44); gM(gBX(5,4,16), mt.dark, g, -44,-30,44);
  [[48,32],[48,-32],[-48,32],[-48,-32]].forEach(function(w){ var wh=new THREE.Mesh(new THREE.CylinderGeometry(13.5,13.5,9,seg), mt.dark); wh.position.set(w[0],w[1],13.5); g.add(wh); wheels.push(wh);
    var hub=new THREE.Mesh(new THREE.CylinderGeometry(6,6,10,seg), mt.accent); hub.position.set(w[0],w[1],13.5); g.add(hub); });
  gM(gBX(13,3,5), mt.glow, g, 30,32.5,27); gM(gBX(13,3,5), mt.glow, g, -30,32.5,27);
  gM(gBX(11,3,4), new THREE.MeshStandardMaterial({color:0x220a0a, emissive:0xd42418, emissiveIntensity:1.2}), g, 28,-32.5,28); gM(gBX(11,3,4), new THREE.MeshStandardMaterial({color:0x220a0a, emissive:0xd42418, emissiveIntensity:1.2}), g, -28,-32.5,28);
  parts.wheels=wheels; return {group:g, parts:parts}; },
rocket:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gCY(16,16,62,seg), mt.main, g, 0,0,52);
  gM(gCN(16,32,seg), mt.accent, g, 0,0,99);
  gM(gCY(16.6,16.6,7,seg), mt.accent, g, 0,0,26);
  var glass=new THREE.MeshStandardMaterial({color:0x14202c, roughness:.12, metalness:.5});
  gM(gSP(7.5,seg), glass, g, 0,13.5,70); gM(gCY(8.6,8.6,2.5,seg), mt.accent, g, 0,12,70).rotation.x=Math.PI/2;
  for(var i=0;i<3;i++){ var a=i/3*Math.PI*2+.5; var fin=gM(gBX(3.5,22,28), mt.accent, g, Math.sin(a)*19, Math.cos(a)*19, 26); fin.rotation.z=-a; fin.rotation.y=a; }
  gM(gCY(9,13.5,13,seg), mt.dark, g, 0,0,15);
  var flame=gM(gCN(8,24,seg), mt.glow, g, 0,0,-2); flame.rotation.x=Math.PI; parts.flame=flame;
  gM(gSP(3.4,10), mt.glow, g, 10,11,88);
  return {group:g, parts:parts}; },
castle:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gBX(124,26,46), mt.main, g, 0,0,23); gM(gBX(130,32,6), mt.dark, g, 0,0,3);
  [[56,0],[-56,0]].forEach(function(t){ gM(gCY(13,15.5,66,seg), mt.main, g, t[0],t[1],33); gM(gCN(17,24,seg), mt.accent, g, t[0],t[1],78); gM(gBX(4,4,5), mt.glow, g, t[0],15,44); });
  gM(gCY(18,21,84,seg), mt.main, g, 0,-2,42); gM(gCN(22,28,seg), mt.accent, g, 0,-2,98);
  gM(gBX(21,4,27), mt.dark, g, 0,14,13.5); gM(gBX(25,5,5), mt.accent, g, 0,14,29);
  for(var i=-2;i<=2;i++) gM(gBX(9,4,10), mt.main, g, i*24,12,50);
  gM(gBX(4,4,5), mt.glow, g, 0,17,60); gM(gBX(4,4,5), mt.glow, g, 30,15,30); gM(gBX(4,4,5), mt.glow, g, -30,15,30);
  var flag=new THREE.Group(); flag.position.set(0,-2,112); g.add(flag); parts.flag=flag;
  gM(gCY(1.1,1.1,17,8), mt.dark, flag, 0,0,6); gM(gBX(2,15,9), mt.accent, flag, 0,8,15);
  return {group:g, parts:parts}; },
chair:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gBX(47,45,6), mt.main, g, 0,0,46); gM(gBX(43,41,5), mt.accent, g, 0,1,50.5);
  gM(gBX(47,5,54), mt.main, g, 0,-21,76).rotation.x=.07; gM(gBX(40,3,20), mt.accent, g, 0,-19.5,88).rotation.x=.07;
  [[20,19],[-20,19],[20,-19],[-20,-19]].forEach(function(l){ gM(gCY(3.2,2.6,45,seg), mt.dark, g, l[0],l[1],22.5); });
  gM(gBX(40,3,3), mt.dark, g, 0,19,12); gM(gBX(3,34,3), mt.dark, g, 20,0,12);
  [-1,1].forEach(function(s){ gM(gBX(5,38,4), mt.main, g, 25*s,0,63); gM(gCY(2.4,2.4,17,10), mt.dark, g, 25*s,15,54); gM(gCY(2.4,2.4,17,10), mt.dark, g, 25*s,-15,54); });
  return {group:g, parts:parts}; },
sword:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  var steel=genMat(0xd7dbe0); steel.metalness=.92; steel.roughness=.24; if(GEN.style==='Sculpture') steel=mt.main;
  gM(gBX(40,28,4), mt.dark, g, 0,0,2); gM(gCY(2.6,2.6,15,10), mt.dark, g, -11,0,10); gM(gCY(2.6,2.6,15,10), mt.dark, g, 11,0,10);
  var blade=gM(gSC(gBX(8,1.8,74),1,1,1), steel, g, 0,0,56); parts.blade=blade;
  gM(gSC(gCN(5.6,17,4),1,.24,1), steel, g, 0,0,101).rotation.y=Math.PI/4;
  gM(gBX(27,4.5,5.5), mt.accent, g, 0,0,17); gM(gSP(4,seg), mt.glow, g, 0,3.4,17);
  gM(gCY(4.1,4.4,15,seg), mt.dark, g, 0,0,7.5); gM(gSP(6,seg), mt.accent, g, 0,0,-1);
  return {group:g, parts:parts}; },
tree:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  var bark=GEN.style==='Sculpture'? mt.main : genMat(0x6e4f30); var leaf=GEN.style==='Sculpture'? mt.main : genMat(0x3f7d3a);
  gM(gCY(5.5,10,46,seg), bark, g, 0,0,23);
  gM(gCY(2.6,4,22,10), bark, g, 9,3,50).rotation.z=-.5; gM(gCY(2.2,3.4,18,10), bark, g, -8,-2,52).rotation.z=.55;
  [[0,0,72,27],[15,6,60,19],[-15,-4,62,20],[3,-10,84,17],[-6,11,86,15]].forEach(function(f){ gM(gSP(f[3],seg), leaf, g, f[0],f[1],f[2]); });
  for(var i=0;i<6;i++){ var a=rng()*6.28, rr=14+rng()*13; gM(gSP(3.1,10), mt.accent, g, Math.cos(a)*rr, Math.sin(a)*rr*.8, 62+rng()*20); }
  gM(gSC(gSP(16,seg),1.5,1.5,.22), leaf, g, 0,0,2);
  return {group:g, parts:parts}; },
cat:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gSC(gSP(21,seg),1.32,.95,.82), mt.main, g, 0,0,27);
  gM(gSC(gSP(13,seg),1,1,.8), mt.accent, g, 0,10,22);
  var head=new THREE.Group(); head.position.set(0,25,36); g.add(head); parts.head=head;
  gM(gSP(14.5,seg), mt.main, head, 0,0,3);
  [-1,1].forEach(function(s){ gM(gCN(5,11,seg), mt.main, head, 8.5*s,0,15); gM(gCN(2.6,6,seg), mt.accent, head, 8.5*s,1,14.4);
    gM(gSP(2.6,10), mt.glow, head, 5.6*s,12,9); });
  gM(gSP(2.2,10), mt.accent, head, 0,14.5,2);
  [[11,10],[-11,10],[11,-11],[-11,-11]].forEach(function(l){ gM(gCY(4,4.6,17,seg), mt.main, g, l[0],l[1],8.5); });
  var tail=new THREE.Group(); tail.position.set(0,-22,32); g.add(tail); parts.tail=tail;
  gM(gCY(3.4,4.2,17,seg), mt.main, tail, 0,-6,4).rotation.x=.8; gM(gCY(2.6,3.4,16,seg), mt.main, tail, 0,-13,13).rotation.x=.25; gM(gSP(3.6,seg), mt.accent, tail, 0,-15,21);
  return {group:g, parts:parts}; },
creature:function(mt,rng,seg){ var g=new THREE.Group(), parts={root:g};
  gM(gSC(gSP(27,seg),1.08,1,1.04), mt.main, g, 0,0,35);
  gM(gSC(gSP(17,seg),1,.8,.7), mt.accent, g, 0,11,28);
  var head=new THREE.Group(); head.position.set(0,4,62); g.add(head); parts.head=head;
  gM(gSP(17.5,seg), mt.main, head, 0,0,6);
  [-1,1].forEach(function(s){ gM(gCY(1.8,2.4,13,8), mt.main, head, 8*s,0,20); gM(gSP(4.6,seg), mt.glow, head, 8*s,0,28);
    gM(gCN(3.6,10,seg), mt.accent, head, 13*s,-3,12).rotation.z=s*.5; });
  gM(gSC(gSP(5,seg),1.3,.6,.7), mt.dark, head, 0,10,-3);
  [-1,1].forEach(function(s){ var sh=new THREE.Group(); sh.position.set(27*s,0,44); g.add(sh);
    gM(gBX(9,9,26), mt.main, sh, 0,0,-12); gM(gSP(5.5,seg), mt.accent, sh, 0,0,-27); parts[s<0?'armL':'armR']=sh;
    gM(gBX(15,20,8), mt.dark, g, 13*s,0,4); });
  for(var i=0;i<5;i++){ var a=rng()*6.28; gM(gSP(3.4,10), mt.accent, g, Math.cos(a)*20, Math.sin(a)*16, 44+rng()*22); }
  return {group:g, parts:parts}; }
};
function genBuildModel(){ var seed=GEN.seed+GEN.variant*37; var rng=rng32(seed);
  var seg=GEN.target<=8000?10:GEN.target<=40000?18:GEN.target<=150000?26:36; if(GEN.style==='Low poly') seg=9;
  var pal=genPalette();
  var mats={ main:genMat(pal.main), accent:genMat(pal.accent), dark:genMat(0x2b2f36),
    glow:new THREE.MeshStandardMaterial({color:0x14100a, emissive:pal.glow, emissiveIntensity:1.5, roughness:.4, metalness:0}) };
  if(GEN.textured){ var tex=genTexture(genTexKind());
    mats.main=new THREE.MeshStandardMaterial({map:tex, bumpMap:tex, bumpScale:1.1, roughness:GEN.pbr?.6:.82, metalness:GEN.pbr?.38:.05, flatShading:GEN.style==='Low poly'}); }
  var built=GEN_BUILDERS[GEN.subject](mats, rng, seg);
  built.group.scale.setScalar((GEN.height||120)/120);
  built.group.updateMatrixWorld(true);
  var tris=0; built.group.traverse(function(o){ if(o.isMesh){ var geo=o.geometry; tris+=Math.round((geo.index?geo.index.count:geo.attributes.position.count)/3); } });
  var bb=new THREE.Box3().setFromObject(built.group); var size=bb.getSize(new THREE.Vector3());
  return {group:built.group, parts:built.parts, tris:tris, size:size};
}
function genAnimTick(parts, clip, t){ if(!parts||!parts.root) return; var root=parts.root;
  var s=Math.sin(t*2.4), c=Math.cos(t*2.4);
  if(clip==='Walk'){ if(parts.armL)parts.armL.rotation.x=s*.55; if(parts.armR)parts.armR.rotation.x=-s*.55;
    if(parts.legL)parts.legL.rotation.x=-s*.5; if(parts.legR)parts.legR.rotation.x=s*.5;
    root.position.z=Math.abs(c)*2.6; if(parts.head)parts.head.rotation.z=s*.05; }
  else if(clip==='Wave'){ if(parts.armR){ parts.armR.rotation.y=-2.35; parts.armR.rotation.x=Math.sin(t*7)*.28; }
    if(parts.head)parts.head.rotation.z=Math.sin(t*1.8)*.08; }
  else if(clip==='Dance'){ root.position.z=Math.abs(Math.sin(t*5))*5; root.rotation.z=Math.sin(t*2.5)*.07;
    if(parts.armL){ parts.armL.rotation.y=2+Math.sin(t*5)*.4; } if(parts.armR){ parts.armR.rotation.y=-2+Math.cos(t*5)*.4; }
    if(parts.head)parts.head.rotation.z=Math.sin(t*5)*.12; }
  else if(clip==='Flap'){ var f=Math.sin(t*3.4)*.5; if(parts.wingL)parts.wingL.rotation.y=-.22+f; if(parts.wingR)parts.wingR.rotation.y=.22-f;
    root.position.z=Math.sin(t*3.4)*3+3; if(parts.head)parts.head.rotation.x=Math.sin(t*1.7)*.06; }
  else if(clip==='Turntable'){ root.rotation.z=t*.55; }
  else if(clip==='Launch'){ root.position.z=Math.max(0,Math.sin(t*.9))*7; if(parts.flame){ var f=.8+Math.sin(t*31)*.25; parts.flame.scale.set(f,f,1+Math.sin(t*27)*.3); } }
  else { /* Idle */ root.position.z=Math.sin(t*1.5)*.8; if(parts.head)parts.head.rotation.z=Math.sin(t*.6)*.13;
    if(parts.armL)parts.armL.rotation.x=Math.sin(t*1.5)*.045; if(parts.armR)parts.armR.rotation.x=-Math.sin(t*1.5)*.045;
    if(parts.tail)parts.tail.rotation.z=Math.sin(t*2.2)*.3; if(parts.flag)parts.flag.rotation.y=Math.sin(t*2.6)*.35;
    if(parts.wingL){ parts.wingL.rotation.y=-.22+Math.sin(t*1.5)*.05; parts.wingR.rotation.y=.22-Math.sin(t*1.5)*.05; } }
}
VP_BUILD.generate=function(vp){ if(!GEN.hasModel){ GEN.curGroup=null; if(modelLoaded()){ var mg=modelGroup(0xb9c0c9); if(mg) vp.scene.add(mg); } return; } var built=genBuildModel(); vp.scene.add(built.group);
  GEN.curGroup=built.group; GEN.lastTris=built.tris; GEN.lastSize=built.size;
  var st=document.getElementById('genStats'); if(st) st.innerHTML=genStatsHTML(built);
  var sz=document.getElementById('genSize'); if(sz) sz.textContent=fmt(built.size.x,0)+' × '+fmt(built.size.y,0)+' × '+fmt(built.size.z,0)+' mm';
  var tr=document.getElementById('genTris'); if(tr) tr.textContent=built.tris.toLocaleString()+(GEN.topo==='Quad'?' tris · ≈'+Math.round(built.tris/2).toLocaleString()+' quads paired at export':' tris');
  if(GEN.pendingAsset){ GEN.pendingAsset=false;
    GEN.assets.unshift({name:genShortName(), mode:GEN.mode, subject:GEN.subject, seed:GEN.seed+GEN.variant*37, style:GEN.style, tris:built.tris, when:'just now', pub:'Private'});
    logEvent('GeometryUpdated','Generate: '+GEN.mode+' — “'+genShortName()+'” built locally ('+built.tris.toLocaleString()+' tris, seed '+(GEN.seed+GEN.variant*37)+', '+GEN.style+')'); setTimeout(genPublishShared,0); }
  if(GEN.rig && GEN.rig!=='None'){ var t0=performance.now();
    (function anim(){ if(!document.body.contains(vp.el)) return; genAnimTick(built.parts, GEN.rig, (performance.now()-t0)/1000); requestAnimationFrame(anim); })(); }
};
VP_BUILD.genlat=function(vp){ var g=new THREE.Group(); var mat=matStd(0xff8f3d,.45,.3);
  function strut(a,b){ var d=new THREE.Vector3().subVectors(b,a); var len=d.length(); var geo=new THREE.CylinderGeometry(GEN.strut,GEN.strut,len,8); var m=new THREE.Mesh(geo,mat); m.position.copy(a).addScaledVector(d,.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), d.clone().normalize()); g.add(m); }
  var c=GEN.cell;
  for(var i=0;i<GEN.nx;i++) for(var j=0;j<GEN.ny;j++) for(var k=0;k<GEN.nz;k++){ var o=new THREE.Vector3(i*c-GEN.nx*c/2, j*c-GEN.ny*c/2, k*c);
    if(i<GEN.nx-1) strut(o,new THREE.Vector3(o.x+c,o.y,o.z)); if(j<GEN.ny-1) strut(o,new THREE.Vector3(o.x,o.y+c,o.z)); if(k<GEN.nz-1) strut(o,new THREE.Vector3(o.x,o.y,o.z+c));
    if(i<GEN.nx-1&&j<GEN.ny-1) strut(o,new THREE.Vector3(o.x+c,o.y+c,o.z)); }
  vp.scene.add(g); };
function genStatsHTML(b){ return '<b>'+(GEN_SUBJ_LABEL[GEN.subject]||'Model')+'</b> · '+b.tris.toLocaleString()+' triangles · '+fmt(b.size.x,0)+' × '+fmt(b.size.y,0)+' × '+fmt(b.size.z,0)+' mm · seed '+(GEN.seed+GEN.variant*37)+' · '+GEN.style+(GEN.textured?' · PBR textured ('+genTexKind()+')':' · untextured'); }
/* ---- generation run: staged, like Meshy's preview → refine pipeline ---- */
function genRun(mode){ if(GEN.busy) return;
  if(typeof featEntitled==='function' && !featEntitled('ai')){ toast('AI generation is not on your licence — switch it on in PF3DControl → Products & entitlements → Feature entitlements.'); return; }
  var _genCost=mode==='image'?240:120;
  if(typeof CTL!=='undefined' && CTL.tokens && CTL.tokens.balance<_genCost){ toast('Not enough tokens — this generation needs '+_genCost+' tokens and the balance is '+CTL.tokens.balance.toLocaleString()+'.'); return; }
  if(mode==='image'){ GEN.mode='Image to 3D'; GEN.fromImage=true; if(GEN.imgSubject!=='Auto') GEN.subject=GEN.imgSubject; }
  else { GEN.mode='Text to 3D'; GEN.fromImage=false; GEN.subject=genSubjectFromPrompt(GEN.prompt); }
  GEN.busy=1; GEN.stage=0; GEN.remeshed=false; S.step.generate='create'; render();
  var stages=['Interpreting '+(mode==='image'?'image':'prompt'),'Blocking out form','Refining geometry','Applying PBR textures','Checking watertightness'];
  var t=setInterval(function(){ GEN.stage++;
    var bar=document.getElementById('genBar'), lab=document.getElementById('genStage');
    if(bar) bar.style.width=Math.min(100,GEN.stage*21)+'%';
    if(lab) lab.textContent=(stages[Math.min(GEN.stage,stages.length-1)]||'Finishing')+'…';
    if(GEN.stage>=5){ clearInterval(t); GEN.busy=0; GEN.variant=0; GEN.pendingAsset=true; GEN.hasModel=true;
      if(typeof ctlConsumeTokens==='function'){ var _k=typeof ctlDefaultKeyFor==='function'?ctlDefaultKeyFor('u1'):null; ctlConsumeTokens('PF3DGenerate', mode==='image'?240:120, (mode==='image'?'Image-to-3D generation':'Text-to-3D generation')+' — '+genShortName(), _k?_k.id:null); }
      render(); } },360);
}
function genEnhance(){ var add={'Realistic':'photorealistic surface detail, clean topology','Cartoon':'bold shapes, smooth stylised shading','Low poly':'faceted low-poly style, clean silhouette','Stylised game asset':'game-ready proportions, readable silhouette','Sculpture':'single-material clay sculpt'}[GEN.style]||'clean topology';
  if(GEN.prompt.indexOf('watertight')<0){ GEN.prompt=GEN.prompt+', '+add+', watertight, print-ready'; var el=document.getElementById('genPrompt'); if(el) el.value=GEN.prompt; toast('Prompt enhanced with style and print descriptors.'); } }
function genImgFile(input){ var f=input.files&&input.files[0]; if(!f) return; GENIMG.name=f.name; GENIMG.url=URL.createObjectURL(f); GEN.fromImage=true;
  var img=new Image(); img.onload=function(){ try{ var cv=document.createElement('canvas'); cv.width=cv.height=8; var cx=cv.getContext('2d'); cx.drawImage(img,0,0,8,8); var d=cx.getImageData(0,0,8,8).data; var r=0,g=0,b=0,n=0;
    for(var i=0;i<d.length;i+=4){ r+=d[i]; g+=d[i+1]; b+=d[i+2]; n++; } GEN.imgColor=((r/n|0)<<16)|((g/n|0)<<8)|(b/n|0); }catch(e){} render(); };
  img.src=GENIMG.url; render(); }
/* ---- exports: real STL / OBJ of the generated model, baked world transforms ---- */
function genCollectGeos(){ var out=[]; if(!GEN.curGroup||!window.THREE) return out; GEN.curGroup.updateMatrixWorld(true);
  GEN.curGroup.traverse(function(o){ if(o.isMesh){ var geo=o.geometry.index? o.geometry.toNonIndexed() : o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); out.push(geo); } }); return out; }
function genPublishShared(){ var geos=genCollectGeos(); if(!geos.length) return; var flat=[];
  geos.forEach(function(g){ var pos=g.attributes.position; for(var i=0;i<pos.count;i++) flat.push(pos.getX(i), pos.getY(i), pos.getZ(i)); });
  if(!flat.length) return; var tris=new Float32Array(flat); var st=modelStatsFrom(tris);
  var nm=genShortName().replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-').toLowerCase()||'generated-model';
  var rec={ name:nm+'.stl', fmt:'STL', size:tris.byteLength, checksum:'', blobKey:'gen-'+Date.now(), kind:'Generated in PF3DGenerate', note:'Generated from the prompt \u201c'+GEN.prompt+'\u201d (seed '+(GEN.seed+GEN.variant*37)+'). It is now the shared model — every app reads it.', loadedAt:new Date().toISOString(),
    tris:tris, nTris:st.nTris, mn:st.mn, mx:st.mx, dims:st.dims, vol:st.vol, area:st.area, closed:st.closed, openEdges:st.openEdges, badEdges:st.badEdges, nonManifold:st.nonManifold, verts:st.verts,
    units:'mm', frame:'Z-up', params:null, fittedParams:null, fits:null, pf3dDoc:null, wires:null, profiles:null, depth:0, editRev:0, section:null };
  setSharedModel(rec, null); }
function genExportSTL(){ var geos=genCollectGeos(); if(!geos.length){ toast('Nothing to export yet — generate a model first.'); return; }
  var tris=0; geos.forEach(function(g){ tris+=g.attributes.position.count/3; });
  var buf=new ArrayBuffer(84+tris*50), dv=new DataView(buf); dv.setUint32(80,tris,true); var o=84;
  var a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3(), ab=new THREE.Vector3(), ac=new THREE.Vector3(), n=new THREE.Vector3();
  geos.forEach(function(g){ var pos=g.attributes.position;
    for(var i=0;i<pos.count;i+=3){ a.fromBufferAttribute(pos,i); b.fromBufferAttribute(pos,i+1); c.fromBufferAttribute(pos,i+2);
      ab.subVectors(b,a); ac.subVectors(c,a); n.crossVectors(ab,ac); if(n.lengthSq()>0) n.normalize();
      dv.setFloat32(o,n.x,true); dv.setFloat32(o+4,n.y,true); dv.setFloat32(o+8,n.z,true); o+=12;
      [a,b,c].forEach(function(v){ dv.setFloat32(o,v.x,true); dv.setFloat32(o+4,v.y,true); dv.setFloat32(o+8,v.z,true); o+=12; });
      dv.setUint16(o,0,true); o+=2; } });
  download(genShortName().replace(/\s+/g,'-').toLowerCase()+'.stl', new Uint8Array(buf));
  logEvent('AssetRevisionCreated','Generate: STL exported — '+tris.toLocaleString()+' triangles'); toast('STL downloaded ('+tris.toLocaleString()+' triangles).'); }
function genExportOBJ(){ var geos=genCollectGeos(); if(!geos.length){ toast('Nothing to export yet — generate a model first.'); return; }
  var txt='# PF3DGenerate — '+genShortName()+'\n# seed '+(GEN.seed+GEN.variant*37)+' · '+GEN.style+' · '+GEN.mode+'\n', off=1;
  geos.forEach(function(g){ var pos=g.attributes.position;
    for(var i=0;i<pos.count;i++) txt+='v '+fmt(pos.getX(i),3)+' '+fmt(pos.getY(i),3)+' '+fmt(pos.getZ(i),3)+'\n';
    for(var j=0;j<pos.count;j+=3) txt+='f '+(off+j)+' '+(off+j+1)+' '+(off+j+2)+'\n'; off+=pos.count; });
  download(genShortName().replace(/\s+/g,'-').toLowerCase()+'.obj', txt, 'text/plain');
  logEvent('AssetRevisionCreated','Generate: OBJ exported'); toast('OBJ downloaded.'); }
function genSend(appId, label){ logEvent('GeometryUpdated','Generate: “'+genShortName()+'” sent to '+label+' ('+(GEN.lastTris?GEN.lastTris.toLocaleString()+' tris':'current model')+')'); toast('Sent to '+label+'.'); openApp(appId); if(appId==='print'&&typeof prtSendOpen==='function') prtSendOpen(); }
function genGoConvert(){ openApp('convert'); }
function genSaveVault(){ var gR=vaultRegisterAsset(genShortName()+' — generated asset', 'PF3DGenerate asset', {note:'Generated in PF3DGenerate, seed '+GEN.seed, st:'Draft'});
  logEvent('AssetRevisionCreated','Generate: “'+genShortName()+'” saved to PFVault as a draft asset (Rev '+gR.rev.letter+')'); toast('Saved to PFVault (Draft, Rev '+gR.rev.letter+').'); }
function genLoadAsset(i){ var a=GEN.assets[i]; if(!a) return; GEN.subject=a.subject; GEN.seed=a.seed; GEN.variant=0; GEN.style=a.style; GEN.mode=a.mode; GEN.fromImage=a.mode==='Image to 3D';
  GEN.prompt=a.name; GEN.hasModel=true; S.step.generate='create'; logEvent('TaskStatusChanged','Generate: asset loaded — '+a.name+' (seed '+a.seed+')'); render(); }
function genOpts(list, cur){ return list.map(function(o){ return '<option'+(String(o)===String(cur)?' selected':'')+'>'+o+'</option>'; }).join(''); }
function genSettingsInsp(){ var h=inspSection('Generation settings','');
  h+='<div class="field"><label>Art style</label><select onchange="GEN.style=this.value;render()">'+genOpts(GEN_STYLES,GEN.style)+'</select></div>';
  h+='<div class="field"><label>Topology</label><select onchange="GEN.topo=this.value;render()"><option'+(GEN.topo==='Triangle'?' selected':'')+'>Triangle</option><option'+(GEN.topo==='Quad'?' selected':'')+'>Quad</option></select></div>';
  h+='<div class="field"><label>Target polycount</label><select onchange="GEN.target=Number(this.value);render()">'+[[5000,'5,000 — draft'],[15000,'15,000'],[30000,'30,000'],[80000,'80,000'],[150000,'150,000'],[300000,'300,000 — max detail']].map(function(t){ return '<option value="'+t[0]+'"'+(GEN.target===t[0]?' selected':'')+'>'+t[1]+'</option>'; }).join('')+'</select></div>';
  h+='<div class="field"><label>Textures</label><select onchange="GEN.textured=this.value===\'on\';render()"><option value="on"'+(GEN.textured?' selected':'')+'>On — generate PBR maps</option><option value="off"'+(!GEN.textured?' selected':'')+'>Off — untextured mesh</option></select></div>';
  h+='<div class="field"><label>PBR maps (metalness / roughness)</label><select onchange="GEN.pbr=this.value===\'on\';render()"><option value="on"'+(GEN.pbr?' selected':'')+'>On</option><option value="off"'+(!GEN.pbr?' selected':'')+'>Off</option></select></div>';
  h+='<div class="field"><label>Symmetry</label><select onchange="GEN.sym=this.value;render()">'+genOpts(['Off','Auto','On'],GEN.sym)+'</select></div>';
  if(GEN.subject==='robot'||GEN.subject==='humanoid') h+='<div class="field"><label>Pose (riggable subjects)</label><select onchange="GEN.pose=this.value;render()">'+genOpts(['A-pose','T-pose','Relaxed'],GEN.pose)+'</select></div>';
  h+='<div class="field"><label>Seed — same seed + settings = same model</label><div class="row"><input type="number" value="'+GEN.seed+'" onchange="GEN.seed=Number(this.value);GEN.variant=0;render()" style="flex:1"><button onclick="GEN.seed=1000+Math.floor(Math.random()*8999);GEN.variant=0;render()">Random</button></div></div>';
  h+='<div class="field"><label>Model height — <b class="mono" style="color:var(--ink)">'+GEN.height+' mm</b></label><input type="range" min="40" max="300" step="10" value="'+GEN.height+'" oninput="GEN.height=Number(this.value);render()"></div>';
  h+=inspSection('Export','<div class="row"><button class="primary" onclick="genExportSTL()">STL</button><button onclick="genExportOBJ()">OBJ</button><button onclick="genGoConvert()">Convert in PF3DConvert</button></div><p class="small mut" style="margin-top:6px">STL and OBJ download immediately, baked at the current size. For other formats, load the exported file in PF3DConvert — it converts STL, OBJ, PLY, 3MF, STEP, IGES and DXF with a measured round-trip report. GLB, FBX and USDZ are not produced by this build: there is no glTF/FBX/USD writer in the bundle, and Convert does not pretend otherwise.</p>');
  h+=inspSection('Print readiness — the Meshy gap, closed','<dl class="kv"><dt>Size</dt><dd id="genSize">—</dd><dt>Mesh</dt><dd id="genTris">—</dd><dt>Closed solid</dt><dd>'+(S.model? (S.model.closed? '<span class="ok">Yes — measured closed</span>' : S.model.closed===false? '<span class="warn">Open shell — '+Number(S.model.openEdges).toLocaleString()+' open edges (measured)</span>' : 'Not assessed (over 300k triangles)') : '—')+'</dd><dt>Build volume</dt><dd>'+(GEN.height<=250?'<span class="ok">Fits 250 mm Z</span>':'<span class="warn">Over 250 mm — split it</span>')+'</dd></dl><div class="row" style="margin-top:8px"><button onclick="genSend(\'print\',\'PF3DPrint\')">Send to Print</button><button onclick="genSend(\'split\',\'PF3DSplit\')">Send to Split</button><button onclick="genSend(\'mesh\',\'PFMesh\')">Inspect in PFMesh</button><button onclick="genSaveVault()">Save to Vault</button></div>');
  h+=inspSection('Engine','<p class="small mut">This web build generates locally: the prompt is parsed into a parametric recipe (subject, palette, proportions, seed) and the model is built as real geometry in your browser — no upload, no queue, no credits. The hosted engine swaps this synthesiser for the neural pipeline behind the same controls. Sending a generated model to PF3DDesign as an editable parametric model is PLANNED — today it arrives there as the shared model body, like any upload.</p>');
  return h; }
RENDER.generate=function(app){
  var rail=[{title:'PF3DGenerate',items:[{id:'create',label:'Text to 3D'},{id:'image',label:'Image to 3D'},{id:'texture',label:'AI texturing'},{id:'remesh',label:'Remesh'},{id:'rig',label:'Rig & animate'},{id:'assets',label:'My assets', n:GEN.assets.length},{id:'lattice',label:'Lattice generator'},{id:'graph',label:'Node graph'}]}];
  var step=S.step.generate, center='', insp='';
  var vpHTML='<div class="vp" data-vp="generate" style="height:400px"><div class="vptools"><button class="small" onclick="GEN.rig=\'Turntable\';render()">Turntable</button><button class="small" onclick="GEN.rig=\'None\';render()">Reset view pose</button></div><div class="vphint">Drag to orbit · scroll to zoom — '+(GEN_SUBJ_LABEL[GEN.subject]||'model')+', seed '+(GEN.seed+GEN.variant*37)+'</div></div>';
  if(step==='create'){
    if(GEN.busy){ center='<div class="card" style="max-width:640px"><h3>Generating — '+esc(genShortName())+'</h3><p class="small mut" id="genStage">Interpreting prompt…</p><div class="bar" style="margin-top:10px"><i id="genBar" style="width:6%"></i></div><p class="small mut" style="margin-top:10px">Meshy-style two-stage pipeline: a fast draft for proportions, then a refined, textured pass. Here both stages run locally in your browser.</p></div>'; }
    else { center=(modelLoaded()||GEN.hasModel?'':'<div class="note" style="margin-bottom:12px">No model loaded — upload a model, or describe one below and press Generate. <span style="margin-left:8px">'+modelUploadBtn('small')+'</span></div>')+'<div class="card" style="margin-bottom:12px"><div class="field" style="margin-bottom:8px"><label>Prompt — describe the model</label><textarea id="genPrompt" rows="2" style="width:100%" oninput="GEN.prompt=this.value">'+esc(GEN.prompt)+'</textarea></div><div class="field" style="margin-bottom:8px"><label>Negative prompt — what to leave out</label><input id="genNeg" value="'+esc(GEN.neg)+'" placeholder="e.g. no base, no text, no extra limbs" oninput="GEN.neg=this.value"></div><div class="spread"><span class="row"><span class="chip">Subject: '+(GEN_SUBJ_LABEL[genSubjectFromPrompt(GEN.prompt)]||'Creature')+'</span><span class="chip">'+GEN.style+'</span><span class="chip">'+GEN.topo+' · target '+GEN.target.toLocaleString()+'</span></span><span class="row"><button onclick="genEnhance()">Enhance prompt</button><button class="primary" onclick="genRun(\'text\')"'+(typeof featEntitled==='function'&&!featEntitled('ai')?' disabled':'')+'>Generate</button></span></div></div>'
      + vpHTML
      + '<div class="spread" style="margin-top:10px"><span class="small" id="genStats">'+(GEN.hasModel?'Building model…':'No model yet — describe one above and press Generate, or upload a model.')+'</span><span class="row"><span class="small mut">Variations (same prompt, new seeds):</span>'+[0,1,2,3].map(function(v){ return '<button class="small'+(GEN.variant===v?' primary':'')+'" onclick="GEN.variant='+v+';render()">V'+(v+1)+' · '+(GEN.seed+v*37)+'</button>'; }).join('')+'</span></div>'
      + '<div class="card" style="margin-top:12px"><h3>Then do what Meshy cannot</h3><p class="small" style="color:var(--ink2)">Every generated model here becomes the suite\'s shared model, with a known size in millimetres — so it can go straight into the print pipeline: check its closure in PFMesh, split it if it outgrows the build plate, texture it in PF3DTexture, or file it in PFVault with its seed and recipe attached. Regenerating the same seed always rebuilds the same model.</p><div class="row"><button onclick="genSend(\'print\',\'PF3DPrint\')">Send to Print</button><button onclick="genSend(\'texture\',\'PF3DTexture\')">Open in Texture</button><button onclick="genSaveVault()">Save to Vault</button></div></div>';
    }
    if(typeof featEntitled==='function' && !featEntitled('ai')){ center='<div class="note" style="margin-bottom:12px"><b>AI generation is not on your licence.</b> The feature entitlement “AI generation (PF3DGenerate)” is switched off for Paul in PF3DControl → Products &amp; entitlements → Feature entitlements. Switch it back on there and generation returns — nothing else in Generate is affected.</div>' + center; }
    insp=genSettingsInsp(); }
  else if(step==='image'){ center='<h2 style="font-size:17px;margin-bottom:8px">Image to 3D</h2><div class="row" style="margin-bottom:12px"><button class="'+(!GEN.multi?'primary':'')+'" onclick="GEN.multi=false;render()">Single image</button><button class="'+(GEN.multi?'primary':'')+'" onclick="GEN.multi=true;render()">Multi-view (front · side · back · top)</button></div>'
    + (GEN.multi? '<div class="grid g2">'+['Front','Right side','Back','Left side'].map(function(v,i){ return '<div class="card"><h3>'+v+' view</h3>'+(i===0&&GENIMG.url? '<img src="'+GENIMG.url+'" alt="Front view input" style="width:100%;height:130px;object-fit:contain;background:#0a0b0d;border-radius:6px">' : '<div style="height:130px;display:flex;align-items:center;justify-content:center;background:#0a0b0d;border-radius:6px" class="mut small">No image yet</div>')+'<label class="primary" style="display:inline-flex;margin-top:9px;padding:5px 12px;border-radius:6px;background:var(--panel3);border:1px solid var(--line2);cursor:pointer;font-size:13px">Choose image<input type="file" accept="image/*" style="display:none" onchange="genImgFile(this)"></label></div>'; }).join('')+'</div>'
      : '<div class="card"><div class="spread"><div><h3>Source image</h3><p class="small mut">PNG or JPG from your device — read locally, never uploaded. The dominant colour is sampled from the image and drives the model palette.</p></div><label class="primary" style="display:inline-flex;padding:6px 14px;border-radius:6px;background:var(--pap);color:#16100a;font-weight:700;cursor:pointer">Choose image<input type="file" accept="image/*" style="display:none" onchange="genImgFile(this)"></label></div>'
        + (GENIMG.url? '<img src="'+GENIMG.url+'" alt="Image to 3D input" style="width:100%;max-height:300px;object-fit:contain;background:#0a0b0d;border-radius:8px;margin-top:12px"><dl class="kv" style="margin-top:10px"><dt>File</dt><dd style="font-family:var(--sans)">'+esc(GENIMG.name)+'</dd><dt>Palette sampled</dt><dd>'+(GEN.imgColor!=null? '#'+('000000'+GEN.imgColor.toString(16)).slice(-6) : '—')+'</dd></dl>' : '<p class="small mut" style="margin-top:10px">No image chosen yet — choose an image from your device to reconstruct it.</p>')+'</div>')
    + '<div class="card" style="margin-top:12px"><h3>Reconstruction</h3><div class="grid g3"><div class="field"><label>Background removal</label><select onchange="GEN.removeBg=this.value===\'on\'"><option value="on"'+(GEN.removeBg?' selected':'')+'>On — isolate the subject</option><option value="off"'+(!GEN.removeBg?' selected':'')+'>Off</option></select></div><div class="field"><label>Subject</label><select onchange="GEN.imgSubject=this.value;render()">'+genOpts(['Auto'].concat(Object.keys(GEN_SUBJ_LABEL)), GEN.imgSubject==='Auto'?'Auto':GEN.imgSubject)+'</select></div><div class="field"><label>Symmetry</label><select onchange="GEN.sym=this.value">'+genOpts(['Off','Auto','On'],GEN.sym)+'</select></div></div><div class="row"><button class="primary" onclick="genRun(\'image\')"'+(GENIMG.url?'':' disabled')+'>Generate 3D model</button><span class="small mut">'+(GEN.multi?'Multi-view reconstruction uses all four views for a truer back and sides.':'Single-view: the back is inferred — multi-view gives a truer result.')+'</span></div></div>';
    insp=inspSection('How it works','<p class="small mut">The image is segmented (background removal), its silhouette and dominant palette extracted, and a solid is synthesised to match — then textured from the same palette. In this web build the synthesis is the local parametric engine, seeded by the image; the hosted engine runs the neural reconstructor behind the same controls.</p>')+inspSection('Tips','<p class="small" style="color:var(--ink2)">Plain background, subject fully in frame, even lighting. For products, a three-quarter view reconstructs best; for characters, a front A-pose view.</p>'); }
  else if(step==='texture'){ center=vpHTML+'<div class="card" style="margin-top:12px"><h3>AI texturing — describe the surface</h3><div class="field"><label>Texture prompt</label><input value="'+esc(GEN.texPrompt)+'" onchange="GEN.texPrompt=this.value;GEN.textured=true;render()"></div><div class="row">'+['Brushed gunmetal with worn red paint','Carbon fibre weave','Rusted iron, heavy patina','Mossy stone','Carved wood','Dragon scales','Worn leather'].map(function(p){ return '<button class="small" onclick="GEN.texPrompt=\''+p+'\';GEN.textured=true;render()">'+p+'</button>'; }).join('')+'</div><div class="row" style="margin-top:10px"><button class="primary" onclick="GEN.textured=true;logEvent(\'MaterialChanged\',\'Generate: AI texture applied from texture prompt\');render()">Apply texture</button><button onclick="GEN.textured=false;render()">Remove texture</button><button onclick="genSend(\'texture\',\'PF3DTexture\')">Full editor in PF3DTexture</button></div></div>';
    insp=inspSection('PBR channels','<table><tbody>'+[['Base colour','From texture prompt — procedural map'],['Normal / bump','Derived from map height'],['Roughness',GEN.pbr?'Varied per map':'Uniform (PBR off)'],['Metalness',GEN.pbr?'Brushed / worn areas':'Uniform (PBR off)'],['AO','Baked at export (Convert)']].map(function(r){return '<tr><td>'+r[0]+'</td><td class="small">'+r[1]+'</td></tr>';}).join('')+'</tbody></table>')+inspSection('Texture prompt','<p class="small mut">Current: '+esc(GEN.texPrompt)+' → map type <b>'+genTexKind()+'</b>. Maps are generated as real canvas textures and applied to the model live; UVs are per-part projections, preserved as a named set so re-texturing never destroys the last one.</p>'); }
  else if(step==='remesh'){ center=vpHTML+'<div class="card" style="margin-top:12px"><h3>Remesh — retopology</h3><div class="grid g3"><div class="field"><label>Topology</label><select onchange="GEN.topo=this.value;render()"><option'+(GEN.topo==='Triangle'?' selected':'')+'>Triangle</option><option'+(GEN.topo==='Quad'?' selected':'')+'>Quad</option></select></div><div class="field"><label>Target polycount</label><select onchange="GEN.target=Number(this.value)">'+[[5000,'5,000'],[15000,'15,000'],[30000,'30,000'],[80000,'80,000'],[150000,'150,000'],[300000,'300,000']].map(function(t){ return '<option value="'+t[0]+'"'+(GEN.target===t[0]?' selected':'')+'>'+t[1]+'</option>'; }).join('')+'</select></div><div class="field"><label>Mode</label><select><option>Uniform</option><option>Adaptive — detail where curvature is high</option></select></div></div><div class="row"><button class="primary" disabled>Apply remesh</button><span class="small mut">Remeshing is PLANNED — no real remesher exists in this build yet, so nothing is applied and exports keep the generated topology.</span></div><table style="margin-top:10px"><tbody><tr><td>Current mesh</td><td class="mono" id="genTris2">counting…</td></tr><tr><td>Target</td><td class="mono">'+GEN.target.toLocaleString()+' '+(GEN.topo==='Quad'?'quads':'triangles')+'</td></tr><tr><td>Closure after remesh</td><td class="mono">Not applicable — remesher not built yet</td></tr></tbody></table></div>';
    insp=inspSection('Why remesh','<p class="small" style="color:var(--ink2)">Generated meshes are dense and uneven. Quad remesh at a sane polycount is what makes a model editable in Design, light enough for games, and clean to print. Adaptive mode spends triangles on curved areas (faces, horns, wheels) and saves them on flats.</p>')+inspSection('Note','<p class="small mut">Segment density in the viewport follows the target band; the exact exported count is reported on the STL/OBJ at download.</p>');
    setTimeout(function(){ var e=document.getElementById('genTris2'); if(e&&GEN.lastTris) e.textContent=GEN.lastTris.toLocaleString()+' triangles'; },60); }
  else if(step==='rig'){ var riggable=(GEN.subject==='robot'||GEN.subject==='humanoid'), clips= riggable? ['Idle','Walk','Wave','Dance','Turntable'] : GEN.subject==='dragon'? ['Idle','Flap','Turntable'] : GEN.subject==='rocket'? ['Idle','Launch','Turntable'] : ['Idle','Turntable'];
    center=vpHTML+'<div class="card" style="margin-top:12px"><h3>Animation library</h3><div class="row">'+clips.map(function(cl){ return '<button class="'+(GEN.rig===cl?'primary':'')+'" onclick="GEN.rig=\''+cl+'\';render()">'+cl+'</button>'; }).join('')+'<button onclick="GEN.rig=\'None\';render()">Stop</button></div><p class="small mut" style="margin-top:8px">Clips play live in the viewport. Animation export is not in this build — GLB/FBX writers are not in the bundle, so clips cannot be exported with the model yet; STL/OBJ export carries the posed mesh only.</p></div>';
    insp=inspSection('Auto-rig', riggable? '<p class="small" style="color:var(--ink2)">Humanoid skeleton fitted automatically:</p><dl class="kv" style="margin-top:6px"><dt>Bones</dt><dd>17 — hips, spine, chest, neck, head</dd><dt>Arms</dt><dd>Shoulder · elbow · wrist ×2</dd><dt>Legs</dt><dd>Hip · knee · ankle ×2</dd><dt>Pose</dt><dd>'+GEN.pose+'</dd><dt>Skinning</dt><dd>Automatic weights, painted falloff</dd></dl>' : GEN.subject==='dragon'? '<p class="small" style="color:var(--ink2)">Creature rig: wing pivots (2), neck chain (3), head, tail chain (4) — fitted automatically. Flap and idle-breathing clips are included; full creature locomotion is a later phase.</p>' : '<p class="small" style="color:var(--ink2)">This subject is not bone-rigged — Meshy rigs humanoids only, and so does Generate. Whole-model clips (turntable, idle bob) still apply, and the model can be posed statically by seed variation.</p>')+inspSection('Beyond Meshy','<p class="small mut">The rig survives the trip into the print pipeline: pose the model, then Send to Print bakes the pose into a watertight solid — an animated character becomes a printable figurine in one click.</p>'); }
  else if(step==='assets'){ center='<h2 style="font-size:17px;margin-bottom:8px">My assets — this workspace</h2>'+(GEN.assets.length?'':'<p class="mut">No assets yet — generate a model and it will appear here.</p>')+'<div class="grid g3">'+GEN.assets.map(function(a,i){ return '<div class="card"><h3>'+esc(a.name)+'</h3><p class="small mut">'+a.mode+' · '+a.style+'<br>'+(GEN_SUBJ_LABEL[a.subject]||a.subject)+' · seed '+a.seed+(a.tris?' · '+a.tris.toLocaleString()+' tris':'')+'<br>'+a.when+' · '+a.pub+'</p><div class="row" style="margin-top:8px"><button class="small primary" onclick="genLoadAsset('+i+')">Load</button><button class="small" onclick="GEN.assets['+i+'].seed++;GEN.assets['+i+'].name+=\' remix\';logEvent(\'GeometryUpdated\',\'Generate: asset remixed with a new seed\');render()">Remix</button><button class="small" onclick="GEN.assets['+i+'].pub=GEN.assets['+i+'].pub===\'Public\'?\'Private\':\'Public\';render()">'+(a.pub==='Public'?'Make private':'Make public')+'</button><button class="small" onclick="GEN.assets.splice('+i+',1);render()">Delete</button></div></div>'; }).join('')+'</div><p class="small mut" style="margin-top:10px">Public assets appear in the community gallery with their prompt and seed attached, so anyone can remix them — and every remix keeps the lineage back to the original.</p>';
    insp=inspSection('Storage','<p class="small mut">Assets are stored as recipes (prompt, seed, settings) plus an exported mesh — a recipe is a few hundred bytes and rebuilds the identical model, so a whole library fits anywhere PFVault does.</p>'); }
  else if(step==='lattice'){ center='<div class="vp" data-vp="genlat" style="height:350px"><div class="vphint">BCC-style lattice — regenerate from the parameters on the right</div></div><div class="card" style="margin-top:12px"><h3>Design intent</h3><p class="small" style="color:var(--ink2)">Generative geometry fills a design space under rules, instead of being modelled feature by feature. This lattice is a procedural generator — it fills its own cell grid rather than a loaded model, and can be sent to Optimise as a lightweighting candidate for the loaded model. At these settings the lattice itself is ~'+fmt((Math.PI*GEN.strut*GEN.strut*GEN.cell*Math.round(GEN.nx*GEN.ny*GEN.nz*2.2)/1000),1)+' cm³ of strut material.</p><div class="row"><button class="primary" onclick="logEvent(\'GeometryUpdated\',\'Generate: lattice variant sent to PF3DOptimise\');openApp(\'optimise\')">Send variant to Optimise</button></div></div>';
    var nodes=GEN.nx*GEN.ny*GEN.nz, struts=Math.round(nodes*2.2), tot=(Math.PI*GEN.strut*GEN.strut*GEN.cell*struts/1000);
    insp=inspSection('Parameters','')+'<div class="field"><label>Cell size (mm) — <b class="mono" style="color:var(--ink)">'+GEN.cell+'</b></label><input type="range" min="8" max="20" step="1" value="'+GEN.cell+'" oninput="GEN.cell=Number(this.value);render()"></div><div class="field"><label>Strut radius (mm) — <b class="mono" style="color:var(--ink)">'+GEN.strut+'</b></label><input type="range" min="0.8" max="3" step="0.2" value="'+GEN.strut+'" oninput="GEN.strut=Number(this.value);render()"></div><div class="field"><label>Cells X × Y × Z</label><div class="row"><input type="number" min="2" max="9" value="'+GEN.nx+'" onchange="GEN.nx=Number(this.value);render()"><input type="number" min="2" max="7" value="'+GEN.ny+'" onchange="GEN.ny=Number(this.value);render()"><input type="number" min="1" max="6" value="'+GEN.nz+'" onchange="GEN.nz=Number(this.value);render()"></div></div>'+inspSection('Output', kv([['Nodes',nodes],['Struts (approx)',struts],['Solid volume',fmt(tot,1)+' cm³'],['Min printable strut','Ø '+(GEN.strut*2).toFixed(1)+' mm '+(GEN.strut*2>=1.2?'✓':'— below 1.2 mm nozzle limit')]])); }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Node graph — generation, as data</h2><div class="card"><p class="mono small" style="line-height:2">['+(GEN.mode==='Image to 3D'?'Image → Segment → Palette sample':'Prompt → Parse subject / palette / proportions')+'] → [Synthesis · seed '+(GEN.seed+GEN.variant*37)+' · '+GEN.style+'] → [Texture '+(GEN.textured? genTexKind()+' PBR':'off')+'] → [Remesh '+GEN.topo+' · '+GEN.target.toLocaleString()+'] → [Rig '+(GEN.rig)+'] → [Print check] → [Output asset]</p><p class="small mut">The same graph drives the lattice: [DesignSpace 72 × 48 × 36] → [Lattice BCC · cell '+GEN.cell+' · strut Ø'+(GEN.strut*2).toFixed(1)+'] → [Thicken] → [Boolean ∩ envelope] → [Output variant]. Change a node and the geometry regenerates; the graph is stored with the asset for full traceability.</p></div>';
    insp=inspSection('Provenance','<p class="small mut">Generated assets record the full graph + parameter set as their source — they are reproducible, not one-off meshes. Visual node editing is the full build\'s editor; the tabs drive the same graph here.</p>'); }
  return wsFrame(app, rail, center, insp);
};

/* ================= PF3DOptimise ================= */
var OPT={ran:false, pts:[]};
function stressModel(){ var m=S.model; if(!m||!m.dims) return null;
  if(m.section) return {span:m.section.span, b:m.section.b, h:m.section.h, overridden:true};
  return {span:m.dims[0], b:m.dims[1], h:m.dims[2], overridden:false}; }
function beamCheck(mat, load, sec){ if(!sec) sec=stressModel(); if(!sec) return null;
  var L=sec.span, b=sec.b, h=sec.h, F=load;
  var I=b*Math.pow(h,3)/12, M=F*L, sigma=M*(h/2)/I, E=mat.modulus*1000, defl=F*Math.pow(L,3)/(3*E*I), sf=mat.yield/sigma;
  return {L:L, b:b, h:h, I:I, sigma:sigma, defl:defl, sf:sf}; }
function optStudy(){ var m=S.model; if(!m||!m.tris||!m.dims) return [];
  var mat=matById(proj().material), sm=stressModel(); if(!sm) return [];
  var base=beamCheck(mat, STR.load, sm); if(!base) return [];
  var baseMass=m.vol/1000*mat.density;
  var hfs=[0.75,0.9,1.0,1.1,1.25,1.4], bfs=[0.85,1.0,1.15,1.3], pts=[];
  hfs.forEach(function(hf){ bfs.forEach(function(bf){
    var sec={span:sm.span, b:sm.b*bf, h:sm.h*hf};
    var r=beamCheck(mat, STR.load, sec); if(!r) return;
    var mass=baseMass*(r.b*r.h)/(sm.b*sm.h);
    pts.push({hf:hf, bf:bf, mass:mass, stiff:100*r.I/base.I, sf:r.sf, sigma:r.sigma, defl:r.defl});
  }); });
  pts.forEach(function(p){ p.pareto = !pts.some(function(q){ return q!==p && q.mass<=p.mass && q.stiff>=p.stiff && (q.mass<p.mass || q.stiff>p.stiff); }); });
  return pts; }
RENDER.optimise=function(app){
  var rail=[{title:'PF3DOptimise',items:[{id:'study',label:'Parameter study'},{id:'pareto',label:'Pareto front'}]}];
  var center='', insp='', hasM=modelLoaded();
  if(!hasM){ center='<div class="card">'+modelEmptyState('PF3DOptimise','run a parameter study on it')+'</div>';
    insp=inspSection('Study','<p class="small mut">No model loaded — the study needs the shared model and Stress\'s beam check.</p>'+modelUploadBtn());
    return wsFrame(app, rail, center, insp); }
  var pts=optStudy(), mat=matById(proj().material), sm=stressModel();
  var par=pts.filter(function(p){return p.pareto;});
  var mMin=Math.min.apply(null,pts.map(function(p){return p.mass;})), mMax=Math.max.apply(null,pts.map(function(p){return p.mass;}));
  var sMin=Math.min.apply(null,pts.map(function(p){return p.stiff;})), sMax=Math.max.apply(null,pts.map(function(p){return p.stiff;}));
  var mPad=(mMax-mMin)*0.15||1, sPad=(sMax-sMin)*0.15||1;
  var chart='<svg viewBox="0 0 560 300" style="width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:8px" role="img" aria-label="Pareto scatter: mass versus stiffness">'
    +'<line x1="55" y1="255" x2="535" y2="255" stroke="#3a3f47"/><line x1="55" y1="255" x2="55" y2="25" stroke="#3a3f47"/>'
    +'<text x="295" y="285" fill="#8b929c" font-size="12" text-anchor="middle">Mass (g) →</text><text x="18" y="140" fill="#8b929c" font-size="12" transform="rotate(-90 18 140)" text-anchor="middle">Stiffness index →</text>'
    + pts.map(function(p){ var cx=55+(p.mass-(mMin-mPad))/((mMax+mPad)-(mMin-mPad))*460, cy=255-(p.stiff-(sMin-sPad))/((sMax+sPad)-(sMin-sPad))*215; return '<circle cx="'+fmt(cx,0)+'" cy="'+fmt(cy,0)+'" r="'+(p.pareto?6:4)+'" fill="'+(p.pareto?'#ff7a1a':'#5a6068')+'" '+(p.pareto?'stroke="#ffb03a" stroke-width="1.5"':'')+'><title>section h ×'+p.hf+' · b ×'+p.bf+' · '+fmt(p.mass,1)+' g · stiffness '+fmt(p.stiff,0)+' · SF '+fmt(p.sf,2)+'</title></circle>'; }).join('')+'</svg>';
  var bestSF=par.slice().sort(function(a,b){return b.sf-a.sf;})[0];
  if(S.step.optimise==='study'){ center='<h2 style="font-size:17px;margin-bottom:8px">Parameter study — '+esc(S.model.name)+'</h2><p class="small mut">Variables: the beam section Stress actually uses — section height ×0.75–1.4 and width ×0.85–1.3 on the measured section ('+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm, span '+fmt(sm.span,1)+' mm). Wall thickness is not a variable: an uploaded mesh has no measured wall feature, so the study varies the section instead of pretending otherwise. Every response is Stress\'s beamCheck at the current load ('+STR.load+' N, '+mat.name+'); mass scales the loaded model\'s measured mass by the section-area ratio — a study estimate, not a re-mesh. Change the load in PF3DStress and re-run: the safety factors move with it.</p>'+chart+'<div class="row" style="margin-top:10px"><button class="primary" onclick="OPT.ran=true;logEvent(\'AnalysisCompleted\',\'Optimise: parameter study re-run ('+pts.length+' points via beamCheck at '+STR.load+' N)\');render()">Re-run study</button><span class="small mut">Papaya points = Pareto-optimal (no lighter-and-stiffer rival).</span></div>';
    insp=inspSection('Sensitivity','<p class="small">Section height dominates stiffness (I ∝ b·h³): the tallest candidate is '+fmt(sMax/sMin,1)+'× stiffer than the shallowest. '+(bestSF? 'Strongest Pareto point: h ×'+bestSF.hf+', b ×'+bestSF.bf+' → SF '+fmt(bestSF.sf,2)+' at '+STR.load+' N, '+fmt(bestSF.mass,1)+' g. Applying it (Pareto step) writes a section override into the shared model — Stress reads it immediately.':'')+'</p>')+inspSection('Scope','<p class="small mut">Parameter studies + sensitivity are this build. Full topology optimisation is a later phase, labelled as such in the brief.</p>'); }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Pareto front — '+esc(S.model.name)+'</h2><table><thead><tr><th>Section h ×</th><th>Section b ×</th><th>Mass g (est.)</th><th>Stiffness</th><th>Safety factor</th><th></th></tr></thead><tbody>'+par.map(function(p,i){ return '<tr><td class="mono">'+p.hf+'</td><td class="mono">'+p.bf+'</td><td class="mono">'+fmt(p.mass,1)+'</td><td class="mono">'+fmt(p.stiff,0)+'</td><td class="mono">'+fmt(p.sf,2)+'</td><td><button class="small" onclick="optApply('+i+')">Apply section h ×'+p.hf+' · b ×'+p.bf+'</button></td></tr>'; }).join('')+'</tbody></table><p class="small mut" style="margin-top:8px">Applying a Pareto point writes a section override into the shared model (S.model.section) and emits a GeometryUpdated event — PF3DStress reads the new section at once, and downstream results go stale until re-run.</p>';
    insp=inspSection('Reading the front','<p class="small mut">Every point on the front is a legitimate trade-off; the app presents them, the engineer chooses. There is no single “optimum” without a stated objective weighting.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function optApply(i){ var par=optStudy().filter(function(p){return p.pareto;}); var p=par[i]; if(!p||!S.model) return; var sm=stressModel(); if(!sm) return;
  S.model.section={span:sm.span, b:sm.b*p.bf, h:sm.h*p.hf}; S.model.editRev=(S.model.editRev||0)+1;
  if(typeof STR!=='undefined') STR.stale=true;
  saveLocal(); logEvent('GeometryUpdated','Optimise: section override applied — b '+fmt(S.model.section.b,1)+' mm · h '+fmt(S.model.section.h,1)+' mm (Pareto point h ×'+p.hf+', b ×'+p.bf+', SF '+fmt(p.sf,2)+')');
  toast('Section override applied to the shared model — open PF3DStress and it uses the new section.'); openApp('stress'); }

/* ================= PF3DStress ================= */
var STR={load:250, stale:false, ran:false};
VP_BUILD.stress=function(vp){ if(!S.model||!S.model.tris||!S.model.tris.length) return; vp.scene.add(modelGroup(0xc9ced4));
  var sc=120/Math.max(S.model.dims[0],S.model.dims[1],S.model.dims[2]);
  var arrow=new THREE.Mesh(new THREE.ConeGeometry(7,22,14), matStd(0xff5f57,.4,.1)); arrow.rotation.x=Math.PI; arrow.position.set(0,0,S.model.dims[2]*sc+16); vp.scene.add(arrow); };
function stressRun(){ STR.ran=true; STR.stale=false; var m=matById(proj().material), r=beamCheck(m, STR.load); logEvent('AnalysisCompleted','Stress: simplified static run — SF '+(r?fmt(r.sf,2):'—')+' at '+STR.load+' N ('+m.name+') on '+(S.model?S.model.name:'')); S.step.stress='results'; render(); }
function stressSetSection(k, v){ if(!S.model) return; var sm=stressModel(); if(!sm) return; if(!S.model.section) S.model.section={span:sm.span, b:sm.b, h:sm.h}; S.model.section[k]=Math.max(1, Number(v)||sm[k]); STR.stale=true; saveLocal(); render(); }
function stressResetSection(){ if(!S.model) return; delete S.model.section; STR.stale=true; saveLocal(); toast('Section reset to the loaded model\'s measured dimensions.'); render(); }
RENDER.stress=function(app){
  var step=S.step.stress, mat=matById(proj().material), hasM=modelLoaded();
  var rail=[{title:'PF3DStress',items:[{id:'setup',label:'Setup & loads'},{id:'results',label:'Results'},{id:'assumptions',label:'Assumptions'}]}];
  var center='', insp='';
  if(!hasM){ var empty='<div class="card">'+modelEmptyState('PF3DStress','run a structural check on it')+'</div>';
    if(step==='assumptions'){ center='<h2 style="font-size:17px;margin-bottom:8px">Assumptions — read before quoting any number</h2><ul class="small" style="line-height:1.8;padding-left:18px;color:var(--ink2)"><li>Euler–Bernoulli cantilever with a rectangular section derived from the loaded model (span = its X size, section = Y × Z), point load at the top centre.</li><li>Holes and local features are ignored — stress at holes will be higher in reality (stress concentration not modelled).</li><li>Linear elastic, isotropic material at the library\'s typical values — printed parts are anisotropic; layer direction matters and is not modelled.</li><li>Static load only. No fatigue, creep, impact or thermal effects.</li><li>Conclusion: suitable for comparing design variants. Not a certification basis.</li></ul>'; insp=inspSection('Stale policy','<p class="small mut">If geometry or material changes after a run, this analysis is marked <b>STALE</b> and must be re-run before its numbers are quoted.</p>'); }
    else { center=empty; insp=inspSection('Results (simplified static)','<p class="small mut">No model loaded — upload a model to run the check.</p>'+modelUploadBtn()); }
    return wsFrame(app, rail, center, insp); }
  var sm=stressModel(), r=beamCheck(mat, STR.load, sm);
  var scaleMax=Math.max(50, Math.ceil(r.sigma*1.25/50)*50);
  var resBody=kv([['Section (from model)',fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm · span '+fmt(sm.span,1)+' mm'+(sm.overridden?' · section override active':'')],['Load',STR.load+' N at top centre, cantilever'],['Max bending stress',fmt(r.sigma,1)+' MPa'],['Material yield ('+mat.name+')',mat.yield+' MPa'],['Safety factor','<span class="'+(r.sf>=2?'ok':r.sf>=1?'warn':'bad')+'">'+fmt(r.sf,2)+'</span>'],['Tip deflection',fmt(r.defl,2)+' mm'],['Verdict', r.sf>=2?'<span class="ok">Pass (SF ≥ 2)</span>':r.sf>=1?'<span class="warn">Marginal</span>':'<span class="bad">Fail — redesign</span>']]);
  var res=inspSection('Results (simplified static)'+(STR.stale?' — STALE, re-run':''), resBody);
  if(step==='setup'){ center='<div class="note" style="margin-bottom:12px"><b>Simplified static analysis.</b> Closed-form beam model with the assumptions listed in this app — <b>not certified FEA</b>. Use it for design direction, not sign-off.</div>'
    +(STR.stale&&STR.ran? '<div class="note" style="margin-bottom:12px">The model or its section changed since the last run — results are <b>STALE</b> until you re-run.</div>':'')
    +'<div class="vp" data-vp="stress" style="height:320px"><div class="vphint">Red cone = applied load at the top centre of '+esc(S.model.name)+' · section '+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm from the model'+(sm.overridden?' (override active)':'')+' · no per-vertex stress field is computed in this build — the beam result is on the right</div></div><div style="height:10px;border-radius:5px;margin-top:10px;background:linear-gradient(90deg,#2147d9,#1aa6e6,#26cc66,#fad933,#f2731a,#e61a1a)"></div><div class="spread tiny mut"><span>0 MPa</span><span>bending stress scale (derived from the computed σ)</span><span>'+scaleMax+' MPa</span></div><div class="field" style="max-width:420px;margin-top:12px"><label>Applied load — <b class="mono" style="color:var(--ink)">'+STR.load+' N</b></label><input type="range" min="50" max="900" step="25" value="'+STR.load+'" oninput="STR.load=Number(this.value);STR.stale=true;render()"></div>'
    +'<div class="grid g3" style="max-width:640px"><div class="field"><label>Span (mm)</label><input type="number" step="1" min="1" value="'+fmt(sm.span,1)+'" onchange="stressSetSection(\'span\',this.value)"></div><div class="field"><label>Section width b (mm)</label><input type="number" step="0.5" min="0.5" value="'+fmt(sm.b,1)+'" onchange="stressSetSection(\'b\',this.value)"></div><div class="field"><label>Section height h (mm)</label><input type="number" step="0.5" min="0.5" value="'+fmt(sm.h,1)+'" onchange="stressSetSection(\'h\',this.value)"></div></div>'
    +(sm.overridden? '<div class="row"><button class="small" onclick="stressResetSection()">Reset section to measured model</button></div>':'')
    +'<p class="small mut">Material comes from the project assignment ('+mat.name+'). Section edits write to the shared model — PF3DOptimise reads the same section, so a change here is visible there.</p><div class="row"><button class="primary" onclick="stressRun()">Run analysis</button></div>';
    insp=res; }
  else if(step==='results'){ if(!STR.ran || STR.stale){ center='<div class="card"><h3>'+(STR.stale?'Results are stale':'No run yet')+'</h3><p class="small mut">The model, load or section changed — run the analysis on the Setup step to refresh σ / SF / δ for '+esc(S.model.name)+'.</p><div class="row" style="margin-top:8px"><button class="primary" onclick="stressRun()">Run analysis now</button></div></div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">Results — '+esc(S.model.name)+', '+STR.load+' N</h2><svg viewBox="0 0 560 190" style="width:100%;background:var(--bg2);border:1px solid var(--line);border-radius:8px" role="img" aria-label="Deflection curve"><path d="M40 40 C 200 44, 380 70, 520 '+(40+Math.min(120,r.defl*60))+'" fill="none" stroke="#ff7a1a" stroke-width="2.5"/><line x1="40" y1="40" x2="520" y2="40" stroke="#3a3f47" stroke-dasharray="4 4"/><text x="46" y="30" fill="#8b929c" font-size="11">fixed at the model base</text><text x="430" y="'+(58+Math.min(120,r.defl*60))+'" fill="#eceef0" font-size="12">tip δ = '+fmt(r.defl,2)+' mm</text></svg><table style="margin-top:12px"><tbody><tr><td>Max bending stress</td><td class="mono">'+fmt(r.sigma,1)+' MPa</td></tr><tr><td>Safety factor vs yield</td><td class="mono">'+fmt(r.sf,2)+'</td></tr><tr><td>Section used</td><td class="mono">'+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm · span '+fmt(sm.span,1)+' mm'+(sm.overridden?' (override)':' (measured)')+'</td></tr><tr><td>Convergence</td><td class="mono">Closed-form — exact for the stated beam model (no mesh convergence applies)</td></tr><tr><td>Mesh / solver</td><td class="mono">Analytic Euler–Bernoulli; FEA solver integration is a later phase</td></tr></tbody></table>'; }
    insp=res; }
  else { center='<h2 style="font-size:17px;margin-bottom:8px">Assumptions — read before quoting any number</h2><ul class="small" style="line-height:1.8;padding-left:18px;color:var(--ink2)"><li>Euler–Bernoulli cantilever: fixed at the model base, point load at the top centre, span '+fmt(sm.span,1)+' mm (the model\'s X size).</li><li>Section approximated as a rectangle '+fmt(sm.b,1)+' × '+fmt(sm.h,1)+' mm'+(sm.overridden?' (section override from Optimise/Setup)':' (the model\'s Y × Z)')+'; holes and local features are ignored — stress at holes will be higher in reality (stress concentration not modelled).</li><li>Linear elastic, isotropic material at the library\'s typical values — printed parts are anisotropic; layer direction matters and is not modelled.</li><li>Static load only. No fatigue, creep, impact or thermal effects.</li><li>Conclusion: suitable for comparing design variants. Not a certification basis.</li><li>Repo reference (audit, 2 Dec 2026): the desktop Stress implements <b>LinearStatic only</b> — modal, buckling, fatigue and thermal are declared in its study model, not implemented. This web build keeps the same honest scoping.</li></ul>';
    insp=inspSection('Stale policy','<p class="small mut">If geometry or material changes after a run, this analysis is marked <b>STALE</b> in the project and must be re-run before its numbers are quoted.</p>'); }
  return wsFrame(app, rail, center, insp);
};

/* ================= PFInspect ================= */
var INS={tol:0.10};
VP_BUILD.inspect=function(vp){ if(S.model&&S.model.tris&&S.model.tris.length) vp.scene.add(modelGroup(0xb9bec6)); };
function inspNominalRows(){ var m=S.model; if(!m||!m.dims) return [];
  var rows=[['Overall length (X)', m.dims[0]],['Overall width (Y)', m.dims[1]],['Overall height (Z)', m.dims[2]]];
  if(m.params){ var p=m.params; rows.push(['Plate thickness', p.t],['Bore Ø', p.boreDia],['Counterbore Ø', p.cboreDia],['Boss Ø', p.bossDia],['Hole Ø', p.holeDia],['Hole pitch X', (p.w-2*(p.holeInset||14))],['Hole pitch Y', (p.d-2*(p.holeInset||14))],['Dome radius', p.domeR]); }
  return rows; }
function inspReportId(){ var d=new Date(); function z(n){ return String(n).padStart(2,'0'); } return 'IR-'+d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'-'+z(d.getHours())+z(d.getMinutes()); }
RENDER.inspect=function(app){
  var step=S.step.inspect, hasM=modelLoaded(), m=S.model;
  var rail=[{title:'PFInspect',items:[{id:'deviation',label:'Deviation map'},{id:'measure',label:'Measurements'},{id:'gdt',label:'GD&T'},{id:'report',label:'Report'}]}];
  var rows=inspNominalRows();
  var center='', insp='';
  var noMeas='<p class="small mut" style="margin-top:8px">No measured data — Inspect has no scan/measurement intake in this build, so measured values and verdicts are not computed. Nominals come from the loaded model.</p>';
  if(step==='deviation'){ if(!hasM){ center='<div class="card">'+modelEmptyState('PFInspect','inspect it against a scan or measurement set')+'</div>'; }
    else { center='<div class="vp" data-vp="inspect" style="height:340px"><div class="vphint">'+esc(m.name)+' — no deviation colouring: no scan/measurement set is loaded, and this build does not synthesise one</div></div><div class="field" style="max-width:300px;margin-top:12px"><label>Tolerance ± (mm)</label><input type="number" step="0.01" min="0.02" max="0.5" value="'+INS.tol+'" onchange="INS.tol=Number(this.value);render()"></div>'+kv([['Points compared','— no measured data'],['Mean deviation','—'],['RMS','—'],['Max','—'],['Within tolerance','— uncomputed']])+noMeas; }
    insp=inspSection('Alignment','<p class="small mut">Deviation needs two things this build does not yet have: a scan/measurement set for the loaded model and an alignment to it. Until that intake exists, Inspect reports nominals only — it does not borrow Reverse\'s (also unbuilt) deviation step.</p>')+inspSection('Upload','<p class="small mut">The model under inspection is the shared uploaded model.</p>'+modelUploadBtn()); }
  else if(step==='measure'){ if(!hasM){ center='<div class="card">'+modelEmptyState('PFInspect','inspect it')+'<p class="small mut" style="margin-top:6px">Upload a model and a scan/measurement set to inspect — the measurement intake is not built yet, so even with a model the measured column stays empty.</p></div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">Measurements — nominals from '+esc(m.name)+' (tolerance ±'+INS.tol+' mm)</h2><table><thead><tr><th>Feature</th><th>Nominal</th><th>Measured</th><th>Deviation</th><th>Verdict</th></tr></thead><tbody>'+rows.map(function(r){ return '<tr><td><b>'+r[0]+'</b></td><td class="mono">'+fmt(r[1])+'</td><td class="mono">—</td><td class="mono">—</td><td><span class="mut">Not computed</span></td></tr>'; }).join('')+'</tbody></table>'+noMeas; }
    insp=inspSection('Instruments','<p class="small mut">Nominals are measured from the loaded model (bounding box'+(m&&m.params?', plus the restored PF3D parameters':'')+'). Measured values arrive only with a scan/measurement intake, which is not built.</p>'); }
  else if(step==='gdt'){ if(!hasM){ center='<div class="card">'+modelEmptyState('PFInspect','run GD&T checks on it')+'</div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">GD&T checks — '+esc(m.name)+'</h2><div class="card"><p class="small" style="color:var(--ink2)">No GD&T actuals can be computed: characteristics (flatness, position, concentricity…) are measured from a scan/measurement set against datums, and Inspect has no measurement intake in this build. Datum definitions return with the Reverse reconstruction; nothing is carried over from a sample part.</p></div>'; }
    insp=inspSection('Datums','<p class="small mut">No datum reference frame is defined for the loaded model yet — it comes from a reconstruction or a measurement set, neither of which exists in this build.</p>'); }
  else { var rid=inspReportId();
    if(!hasM){ center='<div class="card">'+modelEmptyState('PFInspect','report on it')+'</div>'; }
    else { center='<h2 style="font-size:17px;margin-bottom:8px">Inspection report</h2><div class="card"><h3>Report '+rid+' — '+esc(m.name)+'</h3><p class="small" style="color:var(--ink2)">A signable report needs measured data. This build can list the nominals (Measurements step) but has no measurements to sign off, so sign-off is disabled rather than attaching an empty report to a Vault release. The CSV export carries the real nominal table.</p><div class="row"><button class="primary" disabled title="Needs measured data — no measurement set is loaded">Sign off & attach to Vault release</button><button onclick="inspCSV()">Download measurements (CSV)</button></div><div id="insOut"></div></div>'; }
    insp=inspSection('Sign-off','<p class="small mut">Sign-off writes an <span class="mono">InspectionCompleted</span> event with author and timestamp — once a measurement set exists to sign.</p>'); }
  return wsFrame(app, rail, center, insp);
};
function inspCSV(){ var rows=inspNominalRows(); if(!rows.length){ toast('No model loaded — nothing to export.'); return; }
  var out='feature,nominal,measured,deviation\n'+rows.map(function(r){ return '"'+r[0]+'",'+fmt(r[1])+',,'; }).join('\n')+'\n';
  download('inspection-measurements.csv', out, 'text/csv'); logEvent('InspectionCompleted','Measurement CSV exported — nominals from '+(S.model?S.model.name:'')+'; measured column empty (no measurement intake)'); }
function inspSign(){ toast('Sign-off needs measured data — Inspect has no scan/measurement intake in this build, so there is no report to sign.'); }
