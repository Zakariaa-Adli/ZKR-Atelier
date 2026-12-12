// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// P3-1: portable project file I/O extracted from app.js. The pure schema/validation
// layer stays in js/project-file.js; this module owns only capture, serialization,
// file input and import orchestration. App state, DOM elements, browser dialogs and
// scene reconstruction are injected through ctx — no globals, no app.js import,
// no circular imports, no event listeners registered at module load.
import { LIMITS, createProjectDocument, serializeProjectDocument, parseProjectFile } from './project-file.js';
import { downloadText as defaultDownloadText } from './report.js';

export function createProjectIO(ctx) {
  const {
    getState,
    getProjectName,
    getRoom,
    getTemplates,
    getCatalog,
    getLanguages,
    getLightPresets,
    getMeasurements,
    getStatusElement,
    getFileInput,
    showToast,
    confirmReplace,
    applyDocument,
    downloadText = defaultDownloadText,
    warn = console.warn,
  } = ctx;

  function projectSchemaOptions() {
    return {
      room: getRoom(),
      templates: getTemplates(),
      catalog: getCatalog(),
      languages: getLanguages(),
      lightPresets: getLightPresets(),
    };
  }

  function captureProjectDocument() {
    const state = getState();
    return createProjectDocument({
      project: {
        name: getProjectName() || 'Untitled Project',
        template: state.template,
        brandColor: state.brandColor,
        language: state.lang,
        room: getRoom(),
        floorCount: Number.isInteger(state.floorCount) ? state.floorCount : 1,
        settings: {
          // Live time auto-advances every frame; its instantaneous phase is UI
          // state, not project data. Persist the canonical live start time so
          // repeated exports of an unchanged project stay byte-identical.
          fireSafety: state.fireSafety,
          cityTime: state.timeAuto ? 10.5 : state.cityTime,
          lightPreset: state.lightPreset, timeAuto: state.timeAuto,
        },
      },
      // Dimensions derive from the catalog/factory at reconstruction time;
      // per-instance procedural variation is not serialized, which keeps
      // repeated save → load → save cycles byte-stable.
      items: state.placedItems.map(i => ({
        id: i.id, type: i.type, x: i.position.x, z: i.position.z, rotation: i.rotation,
        floor: Number.isInteger(i.floor) ? i.floor : 0,
      })),
      measurements: getMeasurements(),
    });
  }

  function setProjectFileStatus(message) {
    const el = getStatusElement();
    if (el) el.textContent = message;
  }

  function saveProjectFile() {
    try {
      const doc = captureProjectDocument();
      const text = serializeProjectDocument(doc);
      const slug = doc.project.name.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'project';
      downloadText(`zkr-${slug}.json`, text, 'application/json;charset=utf-8');
      setProjectFileStatus(`Saved schema ${doc.version} project (${doc.items.length} items).`);
      showToast('Project saved as JSON file', 'fa-file-arrow-down');
      return true;
    } catch (e) {
      warn('ZKR Atelier: project export failed', e);
      setProjectFileStatus('Could not save project file.');
      showToast('Could not save project file', 'fa-triangle-exclamation');
      return false;
    }
  }

  let importInProgress = false;
  async function importProjectDocumentFile(file) {
    if (importInProgress || !file) return false;
    importInProgress = true;
    try {
      if (file.size > LIMITS.MAX_FILE_BYTES) {
        setProjectFileStatus('Import failed: file is too large.');
        showToast('Import failed — file is too large', 'fa-triangle-exclamation');
        return false;
      }
      const text = await file.text();
      const parsed = parseProjectFile(text, projectSchemaOptions());
      if (!parsed.ok) {
        setProjectFileStatus(`Import failed: ${parsed.error}`);
        showToast(`Import failed — ${parsed.error}`, 'fa-triangle-exclamation');
        return false;
      }
      const state = getState();
      if (state.placedItems.length
        && !confirmReplace('Replace the current project with this file? The current local session will be overwritten.')) {
        setProjectFileStatus('Import cancelled.');
        return false;
      }
      const previous = captureProjectDocument();
      try {
        applyDocument(parsed.doc);
        setProjectFileStatus(`Loaded schema ${parsed.doc.version} project (${parsed.doc.items.length} items).`);
        showToast('Project loaded successfully', 'fa-circle-check');
        return true;
      } catch (e) {
        warn('ZKR Atelier: project reconstruction failed, restoring previous project', e);
        try { applyDocument(previous); } catch (rollbackError) { warn('Rollback failed', rollbackError); }
        setProjectFileStatus('Import failed — previous project restored.');
        showToast('Import failed — previous project restored', 'fa-triangle-exclamation');
        return false;
      }
    } catch (e) {
      warn('ZKR Atelier: project import failed', e);
      setProjectFileStatus('Import failed — file could not be read.');
      showToast('Import failed — file could not be read', 'fa-triangle-exclamation');
      return false;
    } finally {
      importInProgress = false;
      const input = getFileInput();
      if (input) input.value = '';
    }
  }

  function requestProjectFile() {
    getFileInput()?.click();
  }

  return {
    projectSchemaOptions,
    captureProjectDocument,
    saveProjectFile,
    requestProjectFile,
    importProjectDocumentFile,
  };
}
