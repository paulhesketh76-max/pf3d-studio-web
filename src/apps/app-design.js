
"use strict";
/* ================= PF3DDesign — SolidWorks / Onshape-style CAD workspace =================
   The layout mirrors the two reference CAD systems: a ribbon toolbar
   (Features / Sketch / Evaluate / View tabs) over a full-bleed graphics area
   with a view cube, a feature tree with rollback and suppression on the left
   (SolidWorks FeatureManager / Onshape feature list), and a context-sensitive
   PropertyManager on the right. Every control acts on the same parametric
   model: dimensions regenerate the solid, rollback and suppression rebuild it
   without later features, the section view clips it with a real clipping
   plane, and the sketch editor shows the driving profiles with live
   dimensions and constraints. */
