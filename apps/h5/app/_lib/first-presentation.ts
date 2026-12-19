// A single read/write transaction serializes once-only feedback across tabs.
export function firstPresentation(id: string) {
  return new Promise<boolean>((resolve) => {
    const open = indexedDB.open('darwindex.guides', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('shown')
    open.onerror = () => resolve(false)
    open.onsuccess = () => {
      const db = open.result
      const transaction = db.transaction('shown', 'readwrite')
      transaction.objectStore('shown').add(true, id)
      transaction.oncomplete = () => resolve(true)
      transaction.onabort = () => resolve(false)
      db.close()
    }
  })
}
