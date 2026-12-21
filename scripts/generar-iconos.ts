/**
 * Genera src/components/iconos/index.tsx con los íconos Solar (480 Design, CC BY 4.0) que usa la app.
 * Solo entran al bundle los que figuran acá: no hay dependencia de íconos en producción.
 * Los nombres exportados son los que usaba la app (antes Lucide) para no tocar cada pantalla.
 *
 * Uso: npm run iconos   (después de agregar o cambiar un ícono en MAPA)
 * Estilo por defecto: bold-duotone. Los controles chicos (flechas, cerrar, tilde, más/menos, buscar,
 * menú) van en "linear", que a 16px se lee mejor que un duotono.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

type Estilo = "bold-duotone" | "linear"
const L: Estilo = "linear"

// nombre en la app → [ícono Solar, estilo]
const MAPA: Record<string, [string, Estilo?]> = {
  AlarmClock: ["alarm"],
  Archive: ["archive"],
  ArchiveRestore: ["archive-up"],
  ArrowDown: ["arrow-down", L],
  ArrowDownUp: ["sort-vertical", L],
  ArrowLeft: ["arrow-left", L],
  ArrowLeftRight: ["transfer-horizontal"],
  ArrowUp: ["arrow-up", L],
  BadgePercent: ["sale"],
  Ban: ["forbidden-circle"],
  Banknote: ["banknote"],
  Bell: ["bell"],
  BellOff: ["bell-off"],
  BellRing: ["bell-bing"],
  BookOpen: ["book-2"],
  BookmarkPlus: ["bookmark-plus"],
  Bug: ["bug"],
  Building2: ["buildings-2"],
  Cake: ["cake"],
  CalendarCheck: ["calendar-check"],
  CalendarCheck2: ["calendar-check"],
  CalendarClock: ["calendar-date"],
  CalendarCog: ["calendar-range"],
  CalendarDays: ["calendar"],
  CalendarHeart: ["calendar-mark"],
  CalendarPlus: ["calendar-add"],
  CalendarX2: ["calendar-x"],
  Camera: ["camera"],
  ChartColumn: ["chart-2"],
  ChartColumnBig: ["chart-square"],
  ChartLine: ["graph-up"],
  Check: ["check", L],
  CheckIcon: ["check", L],
  ChevronDown: ["alt-arrow-down", L],
  ChevronDownIcon: ["alt-arrow-down", L],
  ChevronLeft: ["alt-arrow-left", L],
  ChevronRight: ["alt-arrow-right", L],
  ChevronRightIcon: ["alt-arrow-right", L],
  ChevronUp: ["alt-arrow-up", L],
  ChevronUpIcon: ["alt-arrow-up", L],
  ChevronsLeft: ["double-alt-arrow-left", L],
  CircleAlert: ["danger-circle"],
  CircleCheck: ["check-circle"],
  CircleCheckIcon: ["check-circle"],
  CircleHelp: ["question-circle"],
  CircleX: ["close-circle"],
  ClipboardList: ["clipboard-list"],
  Clock: ["clock-circle"],
  CloudUpload: ["cloud-upload"],
  Copy: ["copy"],
  CreditCard: ["card"],
  Delete: ["backspace"],
  Dices: ["dice"],
  DoorOpen: ["login-3"],
  Download: ["download-minimalistic"],
  Dumbbell: ["dumbbell-large"],
  Ellipsis: ["menu-dots"],
  EllipsisVertical: ["menu-dots-vertical"],
  Eye: ["eye"],
  EyeOff: ["eye-closed"],
  FileHeart: ["clipboard-heart"],
  FileSpreadsheet: ["file-spreadsheet"],
  Flame: ["fire"],
  HeartHandshake: ["hand-heart"],
  HeartPulse: ["heart-pulse"],
  History: ["history"],
  Hourglass: ["hourglass"],
  House: ["home-2"],
  IdCard: ["user-id"],
  ImageUp: ["gallery-add"],
  Info: ["info-circle"],
  InfoIcon: ["info-circle"],
  KeyRound: ["key"],
  Landmark: ["bank"],
  LayoutDashboard: ["widget-2"],
  LayoutGrid: ["widget"],
  ListChecks: ["checklist-minimalistic"],
  ListTodo: ["list-check"],
  Lock: ["lock"],
  LockKeyhole: ["lock-keyhole"],
  LogOut: ["logout-3"],
  Mail: ["letter"],
  MailCheck: ["letter-opened"],
  MailPlus: ["letter-unread"],
  MapPin: ["map-point"],
  MapPinPlus: ["map-point-add"],
  Maximize: ["full-screen", L],
  Medal: ["medal-ribbon-star"],
  Megaphone: ["megaphone"],
  Menu: ["hamburger-menu", L],
  MessageCircle: ["chat-round-dots"],
  Minus: ["minus", L],
  MinusIcon: ["minus", L],
  Monitor: ["monitor"],
  MonitorSmartphone: ["devices"],
  Moon: ["moon"],
  MoreHorizontal: ["menu-dots"],
  NotebookPen: ["notebook"],
  OctagonXIcon: ["danger"],
  Package: ["box"],
  PackageOpen: ["box-minimalistic"],
  PackagePlus: ["add-square"],
  Pencil: ["pen"],
  PersonStanding: ["body"],
  Phone: ["phone"],
  PhoneCall: ["phone-calling"],
  Play: ["play"],
  Plus: ["add", L],
  Pointer: ["cursor"],
  Printer: ["printer"],
  QrCode: ["qr-code"],
  RefreshCw: ["refresh", L],
  Repeat: ["repeat"],
  Rocket: ["rocket"],
  RotateCcw: ["restart", L],
  RotateCw: ["refresh", L],
  Ruler: ["ruler"],
  ScanLine: ["scanner"],
  Search: ["magnifer", L],
  SearchIcon: ["magnifer", L],
  Send: ["plain"],
  Server: ["server"],
  Settings: ["settings"],
  Settings2: ["tuning-2"],
  Share2: ["share"],
  ShieldCheck: ["shield-check"],
  ShieldX: ["shield-cross"],
  ShoppingBag: ["bag-4"],
  ShoppingCart: ["cart-large-2"],
  Siren: ["siren-rounded"],
  SlidersHorizontal: ["tuning"],
  Smartphone: ["smartphone"],
  Snowflake: ["snowflake"],
  StickyNote: ["notes"],
  Store: ["shop"],
  Sun: ["sun"],
  Tag: ["tag"],
  Tags: ["tag-horizontal"],
  Target: ["target"],
  Timer: ["stopwatch"],
  Trash2: ["trash-bin-minimalistic"],
  TrendingUp: ["graph-new-up"],
  TriangleAlert: ["danger-triangle"],
  TriangleAlertIcon: ["danger-triangle"],
  Trophy: ["cup-star"],
  Truck: ["delivery"],
  Unplug: ["plug"],
  Upload: ["upload-minimalistic"],
  UserCheck: ["user-check-rounded"],
  UserMinus: ["user-minus-rounded"],
  UserPlus: ["user-plus-rounded"],
  UserRound: ["user-rounded"],
  UserX: ["user-cross-rounded"],
  Users: ["users-group-two-rounded"],
  UsersRound: ["users-group-rounded"],
  Venus: ["women"],
  Volume2: ["volume-loud"],
  VolumeX: ["volume-cross"],
  Wallet: ["wallet-money"],
  Weight: ["weigher"],
  Wifi: ["wi-fi-router-round"],
  WifiOff: ["wi-fi-off"],
  X: ["close", L],
  XIcon: ["close", L],
}

// Ruedita de carga: no es un ícono de Solar sino un arco que gira (animate-spin).
const PROPIOS: Record<string, string> = {
  Loader2Icon: '<path d="M21 12a9 9 0 1 1-6.22-8.56" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
}

type Datos = { icons: Record<string, { body: string; width?: number; height?: number }>; aliases?: Record<string, { parent: string }>; width?: number }
const datos: Datos = JSON.parse(readFileSync(join(process.cwd(), "node_modules/@iconify-json/solar/icons.json"), "utf8"))

function cuerpo(nombre: string): string | null {
  const ic = datos.icons[nombre] ?? (datos.aliases?.[nombre] ? datos.icons[datos.aliases[nombre].parent] : undefined)
  return ic ? ic.body.replace(/\s+/g, " ").trim() : null
}

const faltan: string[] = []
const lineas: string[] = []
for (const [app, [solar, estilo = "bold-duotone"]] of Object.entries(MAPA)) {
  const id = `${solar}-${estilo}`
  const b = cuerpo(id)
  if (!b) faltan.push(`${app} → ${id}`)
  else lineas.push(`export const ${app} = crear(${JSON.stringify(app)}, ${JSON.stringify(b)})`)
}
for (const [app, b] of Object.entries(PROPIOS)) lineas.push(`export const ${app} = crear(${JSON.stringify(app)}, ${JSON.stringify(b)})`)
if (faltan.length) {
  console.error("No existen en Solar:\n  " + faltan.join("\n  "))
  process.exit(1)
}

const salida = `// GENERADO por scripts/generar-iconos.ts: no editar a mano (npm run iconos).
// Íconos: Solar Icon Set de 480 Design, licencia CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
import type { SVGProps } from "react"
import { cn } from "cn"

export type IconoProps = SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number | string }
export type Icono = ((props: IconoProps) => React.JSX.Element) & { displayName?: string }

function crear(nombre: string, cuerpo: string): Icono {
  // strokeWidth se acepta por compatibilidad pero no se aplica: cada ícono trae su propio trazo.
  function C({ size = 24, strokeWidth, className, ...props }: IconoProps) {
    void strokeWidth
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden={props["aria-label"] ? undefined : true}
        className={cn("icono", className)}
        {...props}
        dangerouslySetInnerHTML={{ __html: cuerpo }}
      />
    )
  }
  C.displayName = nombre
  return C
}

${lineas.join("\n")}
`
writeFileSync(join(process.cwd(), "src/components/iconos/index.tsx"), salida)
console.log(`OK: ${lineas.length} íconos`)
