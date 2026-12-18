/** Almacén de la cola de pendientes en IndexedDB: sobrevive a cerrar la pestaña, reiniciar la PC o la app. */
import type { Almacen, Pendiente } from "./cola"

const BASE = "molinete-offline"
const TABLA = "pendientes"

let abierta: Promise<IDBDatabase> | null = null

function abrir(): Promise<IDBDatabase> {
  abierta ??= new Promise((ok, mal) => {
    const pedido = indexedDB.open(BASE, 1)
    pedido.onupgradeneeded = () => {
      if (!pedido.result.objectStoreNames.contains(TABLA)) pedido.result.createObjectStore(TABLA, { keyPath: "id" })
    }
    pedido.onsuccess = () => ok(pedido.result)
    pedido.onerror = () => {
      abierta = null
      mal(pedido.error)
    }
  })
  return abierta
}

async function operar<T>(modo: IDBTransactionMode, hacer: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir()
  return new Promise((ok, mal) => {
    const tx = db.transaction(TABLA, modo)
    const pedido = hacer(tx.objectStore(TABLA))
    // Se resuelve al confirmarse la transacción (no antes): así lo guardado ya está en disco.
    tx.oncomplete = () => ok(pedido.result)
    tx.onerror = () => mal(tx.error)
    tx.onabort = () => mal(tx.error)
  })
}

export function almacenIndexedDB(): Almacen {
  return {
    todos: () => operar("readonly", (t) => t.getAll() as IDBRequest<Pendiente[]>),
    guardar: async (p) => {
      await operar("readwrite", (t) => t.put(p))
    },
    quitar: async (id) => {
      await operar("readwrite", (t) => t.delete(id))
    },
  }
}

export const hayIndexedDB = () => typeof indexedDB !== "undefined"
