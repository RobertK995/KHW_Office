// Shared grab-handle row sorting for the Card editor and the Store.
(function (K) {
  'use strict';
  K.bindRowSort = ({ selector, index, move, keyboard = false }) => {
    let armed = null, dragging = null, marker = null;
    const rowAt = target => target.closest?.(selector);
    const clearMarker = () => {
      marker?.classList.remove('drop-before', 'drop-after');
      marker = null;
    };
    const reset = () => {
      clearMarker();
      if (armed) {
        armed.draggable = false;
        armed.classList.remove('dragging');
      }
      armed = dragging = null;
    };
    document.addEventListener('mousedown', e => {
      reset();
      if (e.button !== 0 || !e.target.closest?.('.drag-h')) return;
      armed = rowAt(e.target) || null;
      if (armed) armed.draggable = true;
    });
    document.addEventListener('mouseup', () => { if (!dragging) reset(); });
    document.addEventListener('dragstart', e => {
      const row = rowAt(e.target);
      if (!armed || row !== armed) return;
      dragging = row;
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(index(row)));
    });
    const targetRow = e => {
      const row = rowAt(e.target);
      return row && dragging?.isConnected && row.parentElement === dragging.parentElement ? row : null;
    };
    const afterMiddle = (e, row) => {
      const box = row.getBoundingClientRect();
      return e.clientY > box.top + box.height / 2;
    };
    document.addEventListener('dragover', e => {
      if (!dragging) return;
      clearMarker();
      const row = targetRow(e);
      if (!row) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      marker = row;
      row.classList.add(afterMiddle(e, row) ? 'drop-after' : 'drop-before');
    });
    document.addEventListener('drop', e => {
      const row = targetRow(e);
      if (!row) return;
      e.preventDefault();
      const from = index(dragging);
      const slot = index(row) + (afterMiddle(e, row) ? 1 : 0);
      const to = slot > from ? slot - 1 : slot;
      reset();
      if (from !== to) move(from, to, false);
    });
    document.addEventListener('dragend', reset);
    if (keyboard) document.addEventListener('keydown', e => {
      if (!['ArrowUp', 'ArrowDown'].includes(e.key) || !e.target.closest?.('.drag-h')) return;
      const row = rowAt(e.target);
      if (!row) return;
      e.preventDefault();
      const target = e.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
      if (target?.matches(selector)) move(index(row), index(target), true);
    });
  };
})(window.KHW);
