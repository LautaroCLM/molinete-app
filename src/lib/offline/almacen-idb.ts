/** Almacén de la cola de pendientes en IndexedDB: sobrevive a cerrar la pestaña, reiniciar la PC o la app. */
import type { Almacen, Pendiente } from "./cola"

const BASE = "molinete-offline"
const TABLA = "pendientes"
/** Copias de datos para usar sin conexión (p. ej. los socios para la recepción), guardadas por clave. */
const COPIAS = "copias"

let abierta: Promise<IDBDatabase> | null = null

function abrir(): Promise<IDBDatabase> {
  abierta ??= new Promise((ok, mal) => {
    const pedido = indexedDB.open(BASE, 2)
    pedido.onupgradeneeded = () => {
      const db = pedido.result
      if (!db.objectStoreNames.contains(TABLA)) db.createObjectStore(TABLA, { keyPath: "id" })
      if (!db.objectStoreNames.contains(COPIAS)) db.createObjectStore(COPIAS)
    }
    pedido.onsuccess = () => {
      // Otra pestaña abrió una versión nueva de la base: se suelta esta conexión para no trabarla (se reabre sola).
      pedido.result.onversionchange = () => {
        pedido.result.close()
        abierta = null
      }
      ok(pedido.result)
    }
    pedido.onerror = () => {
      abierta = null
      mal(pedido.error)
    }
  })
  return abierta
}

async function operar<T>(modo: IDBTransactionMode, hacer: (t: IDBObjectStore) => IDBRequest<T>, tabla = TABLA): Promise<T> {
  const db = await abrir()
  return new Promise((ok, mal) => {
    const tx = db.transaction(tabla, modo)
    const pedido = hacer(tx.objectStore(tabla))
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

/** Copia guardada con esa clave, o null. */
export async function leerCopia<T>(clave: string): Promise<T | null> {
  return ((await operar("readonly", (t) => t.get(clave), COPIAS)) as T | undefined) ?? null
}

export async function guardarCopia<T>(clave: string, valor: T): Promise<void> {
  await operar("readwrite", (t) => t.put(valor, clave), COPIAS)
}

/** Borra las copias cuya clave empieza con `prefijo` (p. ej. las de un socio al cerrar su sesión). */
export async function borrarCopiasConPrefijo(prefijo: string): Promise<void> {
  await operar("readwrite", (t) => t.delete(IDBKeyRange.bound(prefijo, prefijo + "\uffff")), COPIAS)
}

/** Borra todas las copias (tienen datos personales). La cola de pendientes no se toca. */
export async function borrarCopias(): Promise<void> {
  await operar("readwrite", (t) => t.clear(), COPIAS)
}

export const hayIndexedDB = () => typeof indexedDB !== "undefined"
