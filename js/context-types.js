// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// Shared JSDoc types for the workspace context.
//
// app.js owns every runtime object in the application; it hands the modules in
// js/*.js one context object through initWorkspace(). This module describes that
// object once, from the members the modules actually read or write, so the seam
// between app.js and the workspace layer has a single documented shape.
//
// It is a type-only module: no runtime values are exported. Three.js handles are
// intentionally opaque (`any`) because Three.js is vendored and has no npm type
// package installed; everything the modules call is typed explicitly.
// @ts-check

/** @typedef {{ x: number, z: number }} Point2 */
/** @typedef {{ x: number, y: number, z: number, clone: () => Vec3Like }} Vec3Like */
/** @typedef {'ok' | 'warning' | 'critical' | 'collision'} Severity */
/** @typedef {'design' | 'inspect' | 'present'} WorkspaceMode */

/**
 * A furniture instance placed on a floor. `id` is a timestamp-based number for
 * placed items and a string for other records, so both are allowed.
 * @typedef {{
 *   id: string | number,
 *   type: string,
 *   name: string,
 *   price: number,
 *   seats: number,
 *   position: Point2,
 *   rotation: number,
 *   dims?: { w: number, d: number, cx?: number, cz?: number },
 *   footprintRadius?: number,
 *   floor?: number,
 * }} PlacedItem
 */

/** @typedef {{ name: string, cat?: string, seats?: number, price?: number, icon?: string, dims?: { w: number, d: number } }} CatalogItem */
/** @typedef {{ label: string, category: string, area: number, capacity?: number, icon?: string, floor?: number, build?: () => void }} TemplateDef */

/** @typedef {{ aId?: string | number, bId?: string | number, id?: string | number, wall?: string, severity: Severity, clearance: number, point: Point2 }} IssueRecord */
/** @typedef {{ worst: Severity }} PerItemRecord */

/**
 * Result of the shared spatial analysis for the active floor. app.js computes it
 * during startup (updateStats) and replaces it on every layout change.
 * @typedef {{
 *   pairs: IssueRecord[],
 *   walls: IssueRecord[],
 *   perItem: Map<string | number, PerItemRecord>,
 *   accessible: boolean,
 *   tightest: number,
 *   evaluated: number,
 *   counts: { collision: number, critical: number, warning: number },
 * }} SpatialAnalysis
 */

/** @typedef {{ subtotal: number, delivery: number, contingency: number, total: number }} CostBreakdown */
/** @typedef {{ status: string, maxDistance: number | null, reachableCount: number, originsAnalyzed: number, unreachableIds: string[], blockedExits: string[], assumptions: { resolution: number, minPassageWidth: number } }} EgressReport */
/** @typedef {{ id: string, dist: number, status: 'compliant' | 'tight' | 'violation', a: Point2, b: Point2 }} MeasurementRecord */
/** @typedef {{ a: Point2, b: Point2, floor: number }} MeasurementSnapshot */

/** @typedef {{
 *   active: boolean,
 *   toggle: (force?: boolean) => void,
 *   click: (event: MouseEvent) => boolean,
 *   move: (event: MouseEvent) => void,
 *   cancelPending: () => boolean,
 *   pending: () => boolean,
 *   list: () => MeasurementRecord[],
 *   remove: (id: string) => void,
 *   clear: () => void,
 *   serialize: () => MeasurementSnapshot[],
 *   restore: (snapshots: unknown) => void,
 *   syncFloor: () => void,
 *   setVisible: (visible: boolean) => void,
 *   frame: () => void,
 * }} MeasureApi
 */

/** @typedef {{ ok: boolean, reason?: string, x?: number, z?: number, unchanged?: boolean, adjusted?: boolean, clamped?: Point2 }} PlacementResult */
/** @typedef {{ ok: boolean, reason?: string, unchanged?: boolean }} RotationResult */

/**
 * The application state shared with the workspace modules. Only the members
 * these modules read are described; app.js keeps additional fields for its own
 * use.
 * @typedef {{
 *   template: string,
 *   brandColor: string,
 *   view: string,
 *   cityScale: 'interior' | 'city',
 *   costPanelOpen: boolean,
 *   firstPerson: boolean,
 *   quality: string,
 *   postFX: boolean,
 *   selectedItem: string | null,
 *   activeItem: PlacedItem | null,
 *   placedItems: PlacedItem[],
 *   analysis: SpatialAnalysis,
 *   egress?: EgressReport | null,
 *   floorCount: number,
 *   activeFloor: number,
 *   maxCapacity: number,
 *   roomArea: number,
 *   projectScore: number,
 *   spaceEfficiencyPct: number,
 * }} WorkspaceState
 */

/**
 * The single object app.js passes to initWorkspace(). Members under "wired by
 * the workspace layer" are assigned during startup, before any consumer calls
 * them; every other member is supplied by app.js.
 * @typedef {{
 *   THREE: unknown,
 *   scene: any,
 *   camera: any,
 *   renderer: any,
 *   controls: any,
 *   outlinePass: any,
 *   container: HTMLElement,
 *   state: WorkspaceState,
 *   ROOM_W: number,
 *   ROOM_D: number,
 *   ROOM_H: number,
 *   ITEM_CATALOG: Record<string, CatalogItem>,
 *   TEMPLATES: Record<string, TemplateDef>,
 *   FURNITURE_CATEGORIES: Array<{ key: string, label: string }>,
 *   rightPanel: HTMLElement | null,
 *   showToast: (message: string, icon?: string) => void,
 *   t: (key: string) => string,
 *   flashSaveStatus: () => void,
 *   computeCostBreakdown: (subtotal: number) => CostBreakdown,
 *   updateBreadcrumb: () => void,
 *   downloadText: (filename: string, text: string, mime?: string) => void,
 *   getMouseIntersection: (event: MouseEvent) => { point: Vec3Like } | null,
 *   focusOnPoint: (point: Vec3Like, distance?: number) => void,
 *   focusSelected: () => void,
 *   setActiveItem: (item: PlacedItem | null) => void,
 *   deselectActiveItem: () => void,
 *   selectItem: (key: string) => void,
 *   disarmMove: () => void,
 *   armMoveSelected: () => void,
 *   setItemPositionChecked: (item: PlacedItem, x: number, z: number) => PlacementResult,
 *   setItemRotationRad: (item: PlacedItem, radians: number) => RotationResult,
 *   rotateSelected: (radians: number) => void,
 *   duplicateActiveItem: () => void,
 *   removePlacedItem: (item: PlacedItem) => void,
 *   undo: () => void,
 *   redo: () => void,
 *   historyState: () => { undo: number, redo: number },
 *   setCityScale: (scale: string) => void,
 *   transitionToView: (view: string) => void,
 *   setQuality: (tier: string) => void,
 *   setPostFX: (enabled: boolean) => void,
 *   qualityTiers: string[],
 *   toggleGrid: () => void,
 *   toggleSnap: () => void,
 *   snapEnabled: boolean,
 *   toggleFireSafety: () => void,
 *   toggleCostPanel: () => void,
 *   enterFirstPerson: () => void,
 *   exitFirstPerson: () => void,
 *   setActiveFloor: (index: number) => void,
 *   addFloor: () => void,
 *   removeTopFloor: () => void,
 *   MAX_FLOORS: number,
 *   openExportModal: () => void,
 *   openHelpModal: () => void,
 *   clearIssue: () => void,
 *   saveProjectFile: () => void,
 *   loadProjectFile: () => void,
 *   closeDrawers: () => void,
 *   getProjectName: () => string,
 *   getExportRef: () => string,
 *   getMode: () => WorkspaceMode,
 *   setMode: (mode: WorkspaceMode) => void,
 *   measure: MeasureApi,
 *   __actions?: Record<string, (...args: any[]) => void>,
 *   __palette?: { open: () => void },
 * }} WorkspaceContext
 */

export {};
