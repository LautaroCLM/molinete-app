
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "asistencias": {
                  Row: {
                    "cliente_id": string | null,"fecha": string,"gym_id": string,"id": string,"origen": string,"sede_id": string,"socio_id": string,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id"?: string | null,"fecha"?: string,"gym_id": string,"id"?: string,"origen"?: string,"sede_id": string,"socio_id": string,"usuario_id"?: string | null
                  }
                  Update: {
                    "cliente_id"?: string | null,"fecha"?: string,"gym_id"?: string,"id"?: string,"origen"?: string,"sede_id"?: string,"socio_id"?: string,"usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "asistencias_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asistencias_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asistencias_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asistencias_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"auditoria": {
                  Row: {
                    "accion": string,"detalle": string,"fecha": string,"gym_id": string,"id": string,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accion": string,"detalle"?: string,"fecha"?: string,"gym_id": string,"id"?: string,"usuario_id"?: string | null
                  }
                  Update: {
                    "accion"?: string,"detalle"?: string,"fecha"?: string,"gym_id"?: string,"id"?: string,"usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "auditoria_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "auditoria_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"aumentos_precios": {
                  Row: {
                    "aplicado_en": string | null,"aplicar_desde": string,"categorias": (string)[],"creado_por": string | null,"created_at": string,"estado": string,"gym_id": string,"id": string,"planes": (string)[],"porcentaje": number,"redondeo": number,"resumen": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "aplicado_en"?: string | null,"aplicar_desde": string,"categorias"?: (string)[],"creado_por"?: string | null,"created_at"?: string,"estado"?: string,"gym_id": string,"id"?: string,"planes"?: (string)[],"porcentaje": number,"redondeo": number,"resumen"?: string | null
                  }
                  Update: {
                    "aplicado_en"?: string | null,"aplicar_desde"?: string,"categorias"?: (string)[],"creado_por"?: string | null,"created_at"?: string,"estado"?: string,"gym_id"?: string,"id"?: string,"planes"?: (string)[],"porcentaje"?: number,"redondeo"?: number,"resumen"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "aumentos_precios_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "aumentos_precios_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"biblioteca_ejercicios": {
                  Row: {
                    "created_at": string,"grupo": string,"gym_id": string,"id": string,"musculo": string | null,"nombre": string,"video_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"grupo"?: string,"gym_id": string,"id"?: string,"musculo"?: string | null,"nombre": string,"video_url"?: string
                  }
                  Update: {
                    "created_at"?: string,"grupo"?: string,"gym_id"?: string,"id"?: string,"musculo"?: string | null,"nombre"?: string,"video_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "biblioteca_ejercicios_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"cajas": {
                  Row: {
                    "apertura": string,"cierre": string | null,"gym_id": string,"id": string,"monto_contado": number | null,"monto_inicial": number,"observaciones": string,"sede_id": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "apertura"?: string,"cierre"?: string | null,"gym_id": string,"id"?: string,"monto_contado"?: number | null,"monto_inicial": number,"observaciones"?: string,"sede_id": string,"usuario_id": string
                  }
                  Update: {
                    "apertura"?: string,"cierre"?: string | null,"gym_id"?: string,"id"?: string,"monto_contado"?: number | null,"monto_inicial"?: number,"observaciones"?: string,"sede_id"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cajas_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cajas_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cajas_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"clases_espera": {
                  Row: {
                    "created_at": string,"fecha": string,"gym_id": string,"horario_id": string,"id": string,"socio_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fecha": string,"gym_id": string,"horario_id": string,"id"?: string,"socio_id": string
                  }
                  Update: {
                    "created_at"?: string,"fecha"?: string,"gym_id"?: string,"horario_id"?: string,"id"?: string,"socio_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clases_espera_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clases_espera_horario_id_fkey"
      columns: ["horario_id"]
isOneToOne: false
      referencedRelation: "clases_horarios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clases_espera_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"clases_horarios": {
                  Row: {
                    "actividad": string,"activo": boolean,"created_at": string,"cupo": number,"dia_semana": number,"duracion_min": number,"gym_id": string,"hora": string,"id": string,"instructor": string,"profesor_id": string | null,"sede_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actividad": string,"activo"?: boolean,"created_at"?: string,"cupo": number,"dia_semana": number,"duracion_min"?: number,"gym_id": string,"hora": string,"id"?: string,"instructor"?: string,"profesor_id"?: string | null,"sede_id": string
                  }
                  Update: {
                    "actividad"?: string,"activo"?: boolean,"created_at"?: string,"cupo"?: number,"dia_semana"?: number,"duracion_min"?: number,"gym_id"?: string,"hora"?: string,"id"?: string,"instructor"?: string,"profesor_id"?: string | null,"sede_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clases_horarios_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clases_horarios_profesor_id_fkey"
      columns: ["profesor_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clases_horarios_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    }
                  ]
                },"clases_reservas": {
                  Row: {
                    "asistencia": string | null,"asistencia_en": string | null,"asistencia_por": string | null,"aviso_pendiente": boolean,"created_at": string,"fecha": string,"gym_id": string,"horario_id": string,"id": string,"origen": string,"socio_id": string,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asistencia"?: string | null,"asistencia_en"?: string | null,"asistencia_por"?: string | null,"aviso_pendiente"?: boolean,"created_at"?: string,"fecha": string,"gym_id": string,"horario_id": string,"id"?: string,"origen": string,"socio_id": string,"usuario_id"?: string | null
                  }
                  Update: {
                    "asistencia"?: string | null,"asistencia_en"?: string | null,"asistencia_por"?: string | null,"aviso_pendiente"?: boolean,"created_at"?: string,"fecha"?: string,"gym_id"?: string,"horario_id"?: string,"id"?: string,"origen"?: string,"socio_id"?: string,"usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clases_reservas_asistencia_por_fkey"
      columns: ["asistencia_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clases_reservas_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clases_reservas_horario_id_fkey"
      columns: ["horario_id"]
isOneToOne: false
      referencedRelation: "clases_horarios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clases_reservas_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clases_reservas_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"compras": {
                  Row: {
                    "anulada_at": string | null,"anulada_por": string | null,"fecha": string,"gym_id": string,"id": string,"motivo_anulacion": string | null,"movimiento_id": string | null,"nota": string,"pago": string,"proveedor_id": string | null,"sede_id": string,"total": number,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anulada_at"?: string | null,"anulada_por"?: string | null,"fecha"?: string,"gym_id": string,"id"?: string,"motivo_anulacion"?: string | null,"movimiento_id"?: string | null,"nota"?: string,"pago": string,"proveedor_id"?: string | null,"sede_id": string,"total": number,"usuario_id": string
                  }
                  Update: {
                    "anulada_at"?: string | null,"anulada_por"?: string | null,"fecha"?: string,"gym_id"?: string,"id"?: string,"motivo_anulacion"?: string | null,"movimiento_id"?: string | null,"nota"?: string,"pago"?: string,"proveedor_id"?: string | null,"sede_id"?: string,"total"?: number,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "compras_anulada_por_fkey"
      columns: ["anulada_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"compras_items": {
                  Row: {
                    "cantidad": number,"compra_id": string,"costo": number,"costo_anterior": number,"gym_id": string,"id": string,"producto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad": number,"compra_id": string,"costo": number,"costo_anterior"?: number,"gym_id": string,"id"?: string,"producto_id": string
                  }
                  Update: {
                    "cantidad"?: number,"compra_id"?: string,"costo"?: number,"costo_anterior"?: number,"gym_id"?: string,"id"?: string,"producto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "compras_items_compra_id_fkey"
      columns: ["compra_id"]
isOneToOne: false
      referencedRelation: "compras"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_items_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "compras_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    }
                  ]
                },"congelamientos": {
                  Row: {
                    "creado_en": string,"desde": string,"dias": number,"gym_id": string,"hasta": string,"id": string,"motivo": string,"socio_id": string,"terminado_en": string | null,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"desde": string,"dias": number,"gym_id": string,"hasta": string,"id"?: string,"motivo"?: string,"socio_id": string,"terminado_en"?: string | null,"usuario_id"?: string | null
                  }
                  Update: {
                    "creado_en"?: string,"desde"?: string,"dias"?: number,"gym_id"?: string,"hasta"?: string,"id"?: string,"motivo"?: string,"socio_id"?: string,"terminado_en"?: string | null,"usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "congelamientos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "congelamientos_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "congelamientos_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"descuentos": {
                  Row: {
                    "activo": boolean,"created_at": string,"desde": string | null,"gym_id": string,"hasta": string | null,"id": string,"nombre": string,"planes": (string)[] | null,"tipo": string,"valor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"created_at"?: string,"desde"?: string | null,"gym_id": string,"hasta"?: string | null,"id"?: string,"nombre": string,"planes"?: (string)[] | null,"tipo": string,"valor": number
                  }
                  Update: {
                    "activo"?: boolean,"created_at"?: string,"desde"?: string | null,"gym_id"?: string,"hasta"?: string | null,"id"?: string,"nombre"?: string,"planes"?: (string)[] | null,"tipo"?: string,"valor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "descuentos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"entrenamiento_series": {
                  Row: {
                    "e1rm": number | null,"ejercicio": string,"entrenamiento_id": string,"es_record": boolean,"gym_id": string,"id": string,"orden": number,"peso": number | null,"repeticiones": number | null,"serie": number,"socio_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "e1rm"?: number | null,"ejercicio": string,"entrenamiento_id": string,"es_record"?: boolean,"gym_id": string,"id"?: string,"orden": number,"peso"?: number | null,"repeticiones"?: number | null,"serie": number,"socio_id": string
                  }
                  Update: {
                    "e1rm"?: number | null,"ejercicio"?: string,"entrenamiento_id"?: string,"es_record"?: boolean,"gym_id"?: string,"id"?: string,"orden"?: number,"peso"?: number | null,"repeticiones"?: number | null,"serie"?: number,"socio_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "entrenamiento_series_entrenamiento_id_fkey"
      columns: ["entrenamiento_id"]
isOneToOne: false
      referencedRelation: "entrenamientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entrenamiento_series_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entrenamiento_series_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"entrenamientos": {
                  Row: {
                    "cliente_id": string,"dia_nombre": string,"finalizado_en": string,"gym_id": string,"id": string,"iniciado_en": string,"rutina_id": string | null,"rutina_nombre": string,"socio_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id": string,"dia_nombre"?: string,"finalizado_en"?: string,"gym_id": string,"id"?: string,"iniciado_en"?: string,"rutina_id"?: string | null,"rutina_nombre"?: string,"socio_id": string
                  }
                  Update: {
                    "cliente_id"?: string,"dia_nombre"?: string,"finalizado_en"?: string,"gym_id"?: string,"id"?: string,"iniciado_en"?: string,"rutina_id"?: string | null,"rutina_nombre"?: string,"socio_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "entrenamientos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entrenamientos_rutina_id_fkey"
      columns: ["rutina_id"]
isOneToOne: false
      referencedRelation: "rutinas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entrenamientos_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"errores_app": {
                  Row: {
                    "digest": string | null,"fecha": string,"gym_id": string | null,"id": number,"mensaje": string,"navegador": string | null,"origen": string,"ruta": string | null,"tipo": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "digest"?: string | null,"fecha"?: string,"gym_id"?: string | null,"id"?: never,"mensaje": string,"navegador"?: string | null,"origen": string,"ruta"?: string | null,"tipo"?: string | null
                  }
                  Update: {
                    "digest"?: string | null,"fecha"?: string,"gym_id"?: string | null,"id"?: never,"mensaje"?: string,"navegador"?: string | null,"origen"?: string,"ruta"?: string | null,"tipo"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "errores_app_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"gym_qr_secretos": {
                  Row: {
                    "gym_id": string,"secreto": string
                  }
                  ComputedFields: never
                  Insert: {
                    "gym_id": string,"secreto"?: string
                  }
                  Update: {
                    "gym_id"?: string,"secreto"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gym_qr_secretos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: true
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"gyms": {
                  Row: {
                    "avisos_email": boolean,"color_acento": string | null,"comunidad_activa": boolean,"created_at": string,"dias_gracia": number,"dias_inactividad": number,"direccion": string,"email": string,"exigir_apto": boolean,"id": string,"localidad": string,"logo_url": string | null,"msg_bienvenida": string | null,"msg_por_vencer": string | null,"msg_vencida": string | null,"nombre": string,"qr_activo": boolean,"qr_modo": string,"qr_token": string,"suspendido": boolean,"suspendido_en": string | null,"suspendido_motivo": string | null,"telefono": string,"venc_dia": number,"venc_dias": number,"venc_tipo": string,"zona_horaria": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avisos_email"?: boolean,"color_acento"?: string | null,"comunidad_activa"?: boolean,"created_at"?: string,"dias_gracia"?: number,"dias_inactividad"?: number,"direccion"?: string,"email"?: string,"exigir_apto"?: boolean,"id"?: string,"localidad"?: string,"logo_url"?: string | null,"msg_bienvenida"?: string | null,"msg_por_vencer"?: string | null,"msg_vencida"?: string | null,"nombre": string,"qr_activo"?: boolean,"qr_modo"?: string,"qr_token"?: string,"suspendido"?: boolean,"suspendido_en"?: string | null,"suspendido_motivo"?: string | null,"telefono"?: string,"venc_dia"?: number,"venc_dias"?: number,"venc_tipo"?: string,"zona_horaria"?: string
                  }
                  Update: {
                    "avisos_email"?: boolean,"color_acento"?: string | null,"comunidad_activa"?: boolean,"created_at"?: string,"dias_gracia"?: number,"dias_inactividad"?: number,"direccion"?: string,"email"?: string,"exigir_apto"?: boolean,"id"?: string,"localidad"?: string,"logo_url"?: string | null,"msg_bienvenida"?: string | null,"msg_por_vencer"?: string | null,"msg_vencida"?: string | null,"nombre"?: string,"qr_activo"?: boolean,"qr_modo"?: string,"qr_token"?: string,"suspendido"?: boolean,"suspendido_en"?: string | null,"suspendido_motivo"?: string | null,"telefono"?: string,"venc_dia"?: number,"venc_dias"?: number,"venc_tipo"?: string,"zona_horaria"?: string
                  }
                  Relationships: [
                    
                  ]
                },"invitaciones": {
                  Row: {
                    "cancelada_en": string | null,"codigo_hash": string,"creada_por": string | null,"created_at": string,"email": string,"gym_id": string,"id": string,"intentos": number,"rol": string,"rol_id": string | null,"usada_en": string | null,"usuario_id": string | null,"vence_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelada_en"?: string | null,"codigo_hash": string,"creada_por"?: string | null,"created_at"?: string,"email": string,"gym_id": string,"id"?: string,"intentos"?: number,"rol": string,"rol_id"?: string | null,"usada_en"?: string | null,"usuario_id"?: string | null,"vence_en"?: string
                  }
                  Update: {
                    "cancelada_en"?: string | null,"codigo_hash"?: string,"creada_por"?: string | null,"created_at"?: string,"email"?: string,"gym_id"?: string,"id"?: string,"intentos"?: number,"rol"?: string,"rol_id"?: string | null,"usada_en"?: string | null,"usuario_id"?: string | null,"vence_en"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitaciones_creada_por_fkey"
      columns: ["creada_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitaciones_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitaciones_rol_id_fkey"
      columns: ["rol_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitaciones_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"mediciones": {
                  Row: {
                    "altura": number | null,"brazo": number | null,"cadera": number | null,"cargada_por": string | null,"cintura": number | null,"created_at": string,"fecha": string,"grasa": number | null,"gym_id": string,"id": string,"musculo": number | null,"muslo": number | null,"notas": string,"origen": string,"pecho": number | null,"peso": number | null,"socio_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "altura"?: number | null,"brazo"?: number | null,"cadera"?: number | null,"cargada_por"?: string | null,"cintura"?: number | null,"created_at"?: string,"fecha": string,"grasa"?: number | null,"gym_id": string,"id"?: string,"musculo"?: number | null,"muslo"?: number | null,"notas"?: string,"origen"?: string,"pecho"?: number | null,"peso"?: number | null,"socio_id": string
                  }
                  Update: {
                    "altura"?: number | null,"brazo"?: number | null,"cadera"?: number | null,"cargada_por"?: string | null,"cintura"?: number | null,"created_at"?: string,"fecha"?: string,"grasa"?: number | null,"gym_id"?: string,"id"?: string,"musculo"?: number | null,"muslo"?: number | null,"notas"?: string,"origen"?: string,"pecho"?: number | null,"peso"?: number | null,"socio_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mediciones_cargada_por_fkey"
      columns: ["cargada_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mediciones_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mediciones_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"mensajes": {
                  Row: {
                    "cuerpo": string,"destinatarios": number,"enviados_email": number,"enviados_push": number,"fecha": string,"gym_id": string,"id": string,"plan_id": string | null,"por_email": boolean,"por_push": boolean,"publico": string,"titulo": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cuerpo": string,"destinatarios"?: number,"enviados_email"?: number,"enviados_push"?: number,"fecha"?: string,"gym_id": string,"id"?: string,"plan_id"?: string | null,"por_email"?: boolean,"por_push"?: boolean,"publico": string,"titulo": string,"usuario_id": string
                  }
                  Update: {
                    "cuerpo"?: string,"destinatarios"?: number,"enviados_email"?: number,"enviados_push"?: number,"fecha"?: string,"gym_id"?: string,"id"?: string,"plan_id"?: string | null,"por_email"?: boolean,"por_push"?: boolean,"publico"?: string,"titulo"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mensajes_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mensajes_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "planes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mensajes_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"mensajes_destinatarios": {
                  Row: {
                    "email_enviado_en": string | null,"email_pendiente": boolean,"gym_id": string,"mensaje_id": string,"socio_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "email_enviado_en"?: string | null,"email_pendiente"?: boolean,"gym_id": string,"mensaje_id": string,"socio_id": string
                  }
                  Update: {
                    "email_enviado_en"?: string | null,"email_pendiente"?: boolean,"gym_id"?: string,"mensaje_id"?: string,"socio_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mensajes_destinatarios_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mensajes_destinatarios_mensaje_id_fkey"
      columns: ["mensaje_id"]
isOneToOne: false
      referencedRelation: "mensajes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mensajes_destinatarios_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"metas_gimnasio": {
                  Row: {
                    "altas": number | null,"gym_id": string,"ingresos": number | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "altas"?: number | null,"gym_id": string,"ingresos"?: number | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "altas"?: number | null,"gym_id"?: string,"ingresos"?: number | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "metas_gimnasio_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: true
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "metas_gimnasio_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"movimientos": {
                  Row: {
                    "anulado_at": string | null,"anulado_por": string | null,"caja_id": string | null,"categoria": string,"cliente_id": string | null,"descripcion": string,"fecha": string,"gym_id": string,"id": string,"medio": string,"monto": number,"motivo_anulacion": string | null,"sede_id": string | null,"tipo": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anulado_at"?: string | null,"anulado_por"?: string | null,"caja_id"?: string | null,"categoria": string,"cliente_id"?: string | null,"descripcion": string,"fecha"?: string,"gym_id": string,"id"?: string,"medio": string,"monto": number,"motivo_anulacion"?: string | null,"sede_id"?: string | null,"tipo": string,"usuario_id": string
                  }
                  Update: {
                    "anulado_at"?: string | null,"anulado_por"?: string | null,"caja_id"?: string | null,"categoria"?: string,"cliente_id"?: string | null,"descripcion"?: string,"fecha"?: string,"gym_id"?: string,"id"?: string,"medio"?: string,"monto"?: number,"motivo_anulacion"?: string | null,"sede_id"?: string | null,"tipo"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimientos_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_caja_id_fkey"
      columns: ["caja_id"]
isOneToOne: false
      referencedRelation: "cajas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"movimientos_stock": {
                  Row: {
                    "cantidad": number,"compra_id": string | null,"fecha": string,"gym_id": string,"id": string,"movimiento_id": string | null,"nota": string,"producto_id": string,"sede_id": string,"tipo": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad": number,"compra_id"?: string | null,"fecha"?: string,"gym_id": string,"id"?: string,"movimiento_id"?: string | null,"nota"?: string,"producto_id": string,"sede_id": string,"tipo": string,"usuario_id": string
                  }
                  Update: {
                    "cantidad"?: number,"compra_id"?: string | null,"fecha"?: string,"gym_id"?: string,"id"?: string,"movimiento_id"?: string | null,"nota"?: string,"producto_id"?: string,"sede_id"?: string,"tipo"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimientos_stock_compra_id_fkey"
      columns: ["compra_id"]
isOneToOne: false
      referencedRelation: "compras"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_stock_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_stock_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_stock_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_stock_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_stock_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"mp_cuentas": {
                  Row: {
                    "conectado_en": string,"conectado_por": string | null,"expira_en": string,"gym_id": string,"mp_user_id": string,"refresh_cifrado": string,"token_cifrado": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conectado_en"?: string,"conectado_por"?: string | null,"expira_en": string,"gym_id": string,"mp_user_id": string,"refresh_cifrado": string,"token_cifrado": string
                  }
                  Update: {
                    "conectado_en"?: string,"conectado_por"?: string | null,"expira_en"?: string,"gym_id"?: string,"mp_user_id"?: string,"refresh_cifrado"?: string,"token_cifrado"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mp_cuentas_conectado_por_fkey"
      columns: ["conectado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mp_cuentas_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: true
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"pagos": {
                  Row: {
                    "activo_anterior": boolean | null,"clases_anterior": number | null,"descuento_id": string | null,"descuento_nombre": string | null,"fecha": string,"gym_id": string,"id": string,"medio": string,"monto": number,"monto_lista": number | null,"movimiento_id": string,"plan_anterior": string | null,"plan_id": string,"snapshot": boolean,"socio_id": string,"usuario_id": string,"vencimiento_anterior": string | null,"vencimiento_hasta": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activo_anterior"?: boolean | null,"clases_anterior"?: number | null,"descuento_id"?: string | null,"descuento_nombre"?: string | null,"fecha"?: string,"gym_id": string,"id"?: string,"medio": string,"monto": number,"monto_lista"?: number | null,"movimiento_id": string,"plan_anterior"?: string | null,"plan_id": string,"snapshot"?: boolean,"socio_id": string,"usuario_id": string,"vencimiento_anterior"?: string | null,"vencimiento_hasta"?: string | null
                  }
                  Update: {
                    "activo_anterior"?: boolean | null,"clases_anterior"?: number | null,"descuento_id"?: string | null,"descuento_nombre"?: string | null,"fecha"?: string,"gym_id"?: string,"id"?: string,"medio"?: string,"monto"?: number,"monto_lista"?: number | null,"movimiento_id"?: string,"plan_anterior"?: string | null,"plan_id"?: string,"snapshot"?: boolean,"socio_id"?: string,"usuario_id"?: string,"vencimiento_anterior"?: string | null,"vencimiento_hasta"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pagos_descuento_id_fkey"
      columns: ["descuento_id"]
isOneToOne: false
      referencedRelation: "descuentos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_plan_anterior_fkey"
      columns: ["plan_anterior"]
isOneToOne: false
      referencedRelation: "planes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "planes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"pagos_online": {
                  Row: {
                    "acreditado_en": string | null,"creado_por": string | null,"created_at": string,"descuento_id": string | null,"descuento_nombre": string | null,"estado": string,"gym_id": string,"id": string,"link": string | null,"monto": number,"monto_lista": number | null,"mp_payment_id": string | null,"origen": string,"pago_id": string | null,"plan_id": string,"preference_id": string | null,"socio_id": string,"vence_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acreditado_en"?: string | null,"creado_por"?: string | null,"created_at"?: string,"descuento_id"?: string | null,"descuento_nombre"?: string | null,"estado"?: string,"gym_id": string,"id"?: string,"link"?: string | null,"monto": number,"monto_lista"?: number | null,"mp_payment_id"?: string | null,"origen": string,"pago_id"?: string | null,"plan_id": string,"preference_id"?: string | null,"socio_id": string,"vence_en"?: string
                  }
                  Update: {
                    "acreditado_en"?: string | null,"creado_por"?: string | null,"created_at"?: string,"descuento_id"?: string | null,"descuento_nombre"?: string | null,"estado"?: string,"gym_id"?: string,"id"?: string,"link"?: string | null,"monto"?: number,"monto_lista"?: number | null,"mp_payment_id"?: string | null,"origen"?: string,"pago_id"?: string | null,"plan_id"?: string,"preference_id"?: string | null,"socio_id"?: string,"vence_en"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pagos_online_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_online_descuento_id_fkey"
      columns: ["descuento_id"]
isOneToOne: false
      referencedRelation: "descuentos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_online_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_online_pago_id_fkey"
      columns: ["pago_id"]
isOneToOne: false
      referencedRelation: "pagos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_online_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "planes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pagos_online_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"perfiles": {
                  Row: {
                    "activo": boolean,"apellido": string,"created_at": string,"email": string,"gym_id": string,"id": string,"inicio": Json | null,"invitacion_pendiente": boolean,"nombre": string,"rol": string,"rol_id": string | null,"sede_actual": string | null,"sede_id": string | null,"ultimo_acceso": string | null,"_da_clases": boolean | null
                  }
                  ComputedFields: "_da_clases"
                  Insert: {
                    "activo"?: boolean,"apellido"?: string,"created_at"?: string,"email": string,"gym_id": string,"id": string,"inicio"?: Json | null,"invitacion_pendiente"?: boolean,"nombre": string,"rol": string,"rol_id"?: string | null,"sede_actual"?: string | null,"sede_id"?: string | null,"ultimo_acceso"?: string | null
                  }
                  Update: {
                    "activo"?: boolean,"apellido"?: string,"created_at"?: string,"email"?: string,"gym_id"?: string,"id"?: string,"inicio"?: Json | null,"invitacion_pendiente"?: boolean,"nombre"?: string,"rol"?: string,"rol_id"?: string | null,"sede_actual"?: string | null,"sede_id"?: string | null,"ultimo_acceso"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "perfiles_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "perfiles_rol_id_fkey"
      columns: ["rol_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "perfiles_sede_actual_fkey"
      columns: ["sede_actual"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "perfiles_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    }
                  ]
                },"planes": {
                  Row: {
                    "activo": boolean,"cantidad_clases": number | null,"created_at": string,"duracion_dias": number | null,"gym_id": string,"id": string,"nombre": string,"precio": number,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"cantidad_clases"?: number | null,"created_at"?: string,"duracion_dias"?: number | null,"gym_id": string,"id"?: string,"nombre": string,"precio": number,"tipo": string
                  }
                  Update: {
                    "activo"?: boolean,"cantidad_clases"?: number | null,"created_at"?: string,"duracion_dias"?: number | null,"gym_id"?: string,"id"?: string,"nombre"?: string,"precio"?: number,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "planes_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"plataforma_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"productos": {
                  Row: {
                    "activo": boolean,"categoria": string,"costo": number,"created_at": string,"gym_id": string,"id": string,"nombre": string,"precio": number,"stock": number,"stock_minimo": number,"ubicacion": string,"visible_socios": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"categoria": string,"costo"?: number,"created_at"?: string,"gym_id": string,"id"?: string,"nombre": string,"precio": number,"stock"?: number,"stock_minimo"?: number,"ubicacion"?: string,"visible_socios"?: boolean
                  }
                  Update: {
                    "activo"?: boolean,"categoria"?: string,"costo"?: number,"created_at"?: string,"gym_id"?: string,"id"?: string,"nombre"?: string,"precio"?: number,"stock"?: number,"stock_minimo"?: number,"ubicacion"?: string,"visible_socios"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "productos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"proveedores": {
                  Row: {
                    "activo": boolean,"created_at": string,"cuit": string,"email": string,"gym_id": string,"id": string,"nombre": string,"notas": string,"telefono": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"created_at"?: string,"cuit"?: string,"email"?: string,"gym_id": string,"id"?: string,"nombre": string,"notas"?: string,"telefono"?: string
                  }
                  Update: {
                    "activo"?: boolean,"created_at"?: string,"cuit"?: string,"email"?: string,"gym_id"?: string,"id"?: string,"nombre"?: string,"notas"?: string,"telefono"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "proveedores_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"push_suscripciones": {
                  Row: {
                    "auth": string,"creada_en": string,"dispositivo": string,"endpoint": string,"gym_id": string,"id": string,"p256dh": string,"qr_token": string,"socio_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"creada_en"?: string,"dispositivo": string,"endpoint": string,"gym_id": string,"id"?: string,"p256dh": string,"qr_token": string,"socio_id": string
                  }
                  Update: {
                    "auth"?: string,"creada_en"?: string,"dispositivo"?: string,"endpoint"?: string,"gym_id"?: string,"id"?: string,"p256dh"?: string,"qr_token"?: string,"socio_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_suscripciones_dispositivo_fkey"
      columns: ["dispositivo"]
isOneToOne: false
      referencedRelation: "socio_dispositivos"
      referencedColumns: ["token"]
    },{
      foreignKeyName: "push_suscripciones_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_suscripciones_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"qr_altas": {
                  Row: {
                    "fecha": string,"gym_id": string,"id": number,"origen": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "fecha"?: string,"gym_id": string,"id"?: never,"origen"?: string | null
                  }
                  Update: {
                    "fecha"?: string,"gym_id"?: string,"id"?: never,"origen"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "qr_altas_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"qr_intentos_fallidos": {
                  Row: {
                    "fecha": string,"gym_id": string,"id": number,"origen": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "fecha"?: string,"gym_id": string,"id"?: never,"origen"?: string | null
                  }
                  Update: {
                    "fecha"?: string,"gym_id"?: string,"id"?: never,"origen"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "qr_intentos_fallidos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"recordatorios": {
                  Row: {
                    "canal": string,"fecha": string,"gym_id": string,"id": string,"socio_id": string,"tipo": string,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "canal"?: string,"fecha"?: string,"gym_id": string,"id"?: string,"socio_id": string,"tipo": string,"usuario_id"?: string | null
                  }
                  Update: {
                    "canal"?: string,"fecha"?: string,"gym_id"?: string,"id"?: string,"socio_id"?: string,"tipo"?: string,"usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recordatorios_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recordatorios_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recordatorios_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "clave": string | null,"created_at": string,"gym_id": string,"id": string,"nombre": string,"permisos": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "clave"?: string | null,"created_at"?: string,"gym_id": string,"id"?: string,"nombre": string,"permisos"?: NonNullable<Json>
                  }
                  Update: {
                    "clave"?: string | null,"created_at"?: string,"gym_id"?: string,"id"?: string,"nombre"?: string,"permisos"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "roles_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"rutina_dias": {
                  Row: {
                    "gym_id": string,"id": string,"nombre": string,"orden": number,"rutina_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "gym_id": string,"id"?: string,"nombre": string,"orden": number,"rutina_id": string
                  }
                  Update: {
                    "gym_id"?: string,"id"?: string,"nombre"?: string,"orden"?: number,"rutina_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rutina_dias_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rutina_dias_rutina_id_fkey"
      columns: ["rutina_id"]
isOneToOne: false
      referencedRelation: "rutinas"
      referencedColumns: ["id"]
    }
                  ]
                },"rutina_ejercicios": {
                  Row: {
                    "descanso": string,"dia_id": string,"gym_id": string,"id": string,"nombre": string,"nota": string,"orden": number,"repeticiones": string,"series": string,"video_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "descanso"?: string,"dia_id": string,"gym_id": string,"id"?: string,"nombre": string,"nota"?: string,"orden": number,"repeticiones"?: string,"series"?: string,"video_url"?: string
                  }
                  Update: {
                    "descanso"?: string,"dia_id"?: string,"gym_id"?: string,"id"?: string,"nombre"?: string,"nota"?: string,"orden"?: number,"repeticiones"?: string,"series"?: string,"video_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rutina_ejercicios_dia_id_fkey"
      columns: ["dia_id"]
isOneToOne: false
      referencedRelation: "rutina_dias"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rutina_ejercicios_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"rutinas": {
                  Row: {
                    "activo": boolean,"created_at": string,"descripcion": string,"gym_id": string,"id": string,"nombre": string,"para_todos": boolean,"socio_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"created_at"?: string,"descripcion"?: string,"gym_id": string,"id"?: string,"nombre": string,"para_todos"?: boolean,"socio_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "activo"?: boolean,"created_at"?: string,"descripcion"?: string,"gym_id"?: string,"id"?: string,"nombre"?: string,"para_todos"?: boolean,"socio_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rutinas_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rutinas_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"sedes": {
                  Row: {
                    "activo": boolean,"created_at": string,"direccion": string,"gym_id": string,"id": string,"nombre": string,"qr_activo": boolean,"qr_modo": string,"qr_token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"created_at"?: string,"direccion"?: string,"gym_id": string,"id"?: string,"nombre": string,"qr_activo"?: boolean,"qr_modo"?: string,"qr_token"?: string
                  }
                  Update: {
                    "activo"?: boolean,"created_at"?: string,"direccion"?: string,"gym_id"?: string,"id"?: string,"nombre"?: string,"qr_activo"?: boolean,"qr_modo"?: string,"qr_token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sedes_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    }
                  ]
                },"socio_codigos_alta": {
                  Row: {
                    "codigo_hash": string,"creado_por": string | null,"created_at": string,"gym_id": string,"intentos": number,"socio_id": string,"vence": string
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo_hash": string,"creado_por"?: string | null,"created_at"?: string,"gym_id": string,"intentos"?: number,"socio_id": string,"vence": string
                  }
                  Update: {
                    "codigo_hash"?: string,"creado_por"?: string | null,"created_at"?: string,"gym_id"?: string,"intentos"?: number,"socio_id"?: string,"vence"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "socio_codigos_alta_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "socio_codigos_alta_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "socio_codigos_alta_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: true
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"socio_dispositivos": {
                  Row: {
                    "created_at": string,"gym_id": string,"socio_id": string,"token": string,"ultimo_uso": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"gym_id": string,"socio_id": string,"token"?: string,"ultimo_uso"?: string
                  }
                  Update: {
                    "created_at"?: string,"gym_id"?: string,"socio_id"?: string,"token"?: string,"ultimo_uso"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "socio_dispositivos_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "socio_dispositivos_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"socio_pins": {
                  Row: {
                    "bloqueado_hasta": string | null,"bloqueos": number,"gym_id": string,"intentos": number,"pin_hash": string,"socio_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bloqueado_hasta"?: string | null,"bloqueos"?: number,"gym_id": string,"intentos"?: number,"pin_hash": string,"socio_id": string,"updated_at"?: string
                  }
                  Update: {
                    "bloqueado_hasta"?: string | null,"bloqueos"?: number,"gym_id"?: string,"intentos"?: number,"pin_hash"?: string,"socio_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "socio_pins_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "socio_pins_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: true
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"socio_rutinas": {
                  Row: {
                    "asignada_en": string,"asignada_por": string | null,"gym_id": string,"id": string,"rutina_id": string,"socio_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asignada_en"?: string,"asignada_por"?: string | null,"gym_id": string,"id"?: string,"rutina_id": string,"socio_id": string
                  }
                  Update: {
                    "asignada_en"?: string,"asignada_por"?: string | null,"gym_id"?: string,"id"?: string,"rutina_id"?: string,"socio_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "socio_rutinas_asignada_por_fkey"
      columns: ["asignada_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "socio_rutinas_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "socio_rutinas_rutina_id_fkey"
      columns: ["rutina_id"]
isOneToOne: false
      referencedRelation: "rutinas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "socio_rutinas_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                },"socios": {
                  Row: {
                    "activo": boolean,"alta_qr_en": string | null,"anonimizado_en": string | null,"apellido": string,"apto_vence": string | null,"avisos_email": boolean,"clases_restantes": number | null,"comunidad_visible": boolean,"congelado_desde": string | null,"congelado_hasta": string | null,"created_at": string,"descuento_id": string | null,"dni": string,"email": string,"emergencia_nombre": string,"emergencia_telefono": string,"fecha_alta": string,"fecha_nacimiento": string | null,"gym_id": string,"id": string,"nombre": string,"observaciones": string,"plan_id": string | null,"telefono": string,"ultima_asistencia": string | null,"vencimiento": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"alta_qr_en"?: string | null,"anonimizado_en"?: string | null,"apellido": string,"apto_vence"?: string | null,"avisos_email"?: boolean,"clases_restantes"?: number | null,"comunidad_visible"?: boolean,"congelado_desde"?: string | null,"congelado_hasta"?: string | null,"created_at"?: string,"descuento_id"?: string | null,"dni": string,"email"?: string,"emergencia_nombre"?: string,"emergencia_telefono"?: string,"fecha_alta"?: string,"fecha_nacimiento"?: string | null,"gym_id": string,"id"?: string,"nombre": string,"observaciones"?: string,"plan_id"?: string | null,"telefono"?: string,"ultima_asistencia"?: string | null,"vencimiento"?: string | null
                  }
                  Update: {
                    "activo"?: boolean,"alta_qr_en"?: string | null,"anonimizado_en"?: string | null,"apellido"?: string,"apto_vence"?: string | null,"avisos_email"?: boolean,"clases_restantes"?: number | null,"comunidad_visible"?: boolean,"congelado_desde"?: string | null,"congelado_hasta"?: string | null,"created_at"?: string,"descuento_id"?: string | null,"dni"?: string,"email"?: string,"emergencia_nombre"?: string,"emergencia_telefono"?: string,"fecha_alta"?: string,"fecha_nacimiento"?: string | null,"gym_id"?: string,"id"?: string,"nombre"?: string,"observaciones"?: string,"plan_id"?: string | null,"telefono"?: string,"ultima_asistencia"?: string | null,"vencimiento"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "socios_descuento_id_fkey"
      columns: ["descuento_id"]
isOneToOne: false
      referencedRelation: "descuentos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "socios_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "socios_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "planes"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_sedes": {
                  Row: {
                    "gym_id": string,"producto_id": string,"sede_id": string,"stock": number
                  }
                  ComputedFields: never
                  Insert: {
                    "gym_id": string,"producto_id": string,"sede_id": string,"stock"?: number
                  }
                  Update: {
                    "gym_id"?: string,"producto_id"?: string,"sede_id"?: string,"stock"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_sedes_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_sedes_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_sedes_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    }
                  ]
                },"tareas": {
                  Row: {
                    "asignada_a": string | null,"creada_en": string,"creada_por": string,"gym_id": string,"hecha_en": string | null,"hecha_por": string | null,"id": string,"para": string | null,"socio_id": string | null,"texto": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asignada_a"?: string | null,"creada_en"?: string,"creada_por"?: string,"gym_id": string,"hecha_en"?: string | null,"hecha_por"?: string | null,"id"?: string,"para"?: string | null,"socio_id"?: string | null,"texto": string
                  }
                  Update: {
                    "asignada_a"?: string | null,"creada_en"?: string,"creada_por"?: string,"gym_id"?: string,"hecha_en"?: string | null,"hecha_por"?: string | null,"id"?: string,"para"?: string | null,"socio_id"?: string | null,"texto"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tareas_asignada_a_fkey"
      columns: ["asignada_a"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tareas_creada_por_fkey"
      columns: ["creada_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tareas_gym_id_fkey"
      columns: ["gym_id"]
isOneToOne: false
      referencedRelation: "gyms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tareas_hecha_por_fkey"
      columns: ["hecha_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tareas_socio_id_fkey"
      columns: ["socio_id"]
isOneToOne: false
      referencedRelation: "socios"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_ahora_gym":
{ Args: { "p_gym": string }; Returns: string
                           },
"_aplicar_aumentos":
{ Args: { "p_gym": string }; Returns: number
                           },
"_caja_abierta":
{ Args: { "p_usuario": string }; Returns: string
                           },
"_caja_operacion":
{ Args: { "p_caja": string,"p_usuario": string }; Returns: string
                           },
"_comunidad_aparece":
{ Args: { "p_socio": string }; Returns: boolean
                           },
"_comunidad_menor":
{ Args: { "p_nacimiento": string }; Returns: boolean
                           },
"_comunidad_nombre":
{ Args: { "p_apellido": string,"p_nombre": string }; Returns: string
                           },
"_comunidad_racha":
{ Args: { "p_socio": string,"p_tz": string }; Returns: number
                           },
"_crear_roles_de_fabrica":
{ Args: { "p_gym": string }; Returns: undefined
                           },
"_da_clases":
{ Args: { "p_perfil": Omit<Database["public"]['Tables']["perfiles"]['Row'], Database["public"]['Tables']["perfiles"]['ComputedFields']> }; Returns: boolean
                           },
"_exigir_permiso":
{ Args: { "p_modulo": string }; Returns: undefined
                           },
"_fecha_operacion":
{ Args: { "p_fecha": string }; Returns: string
                           },
"_hash_codigo_invitacion":
{ Args: { "p_codigo": string }; Returns: string
                           },
"_hoy_gym":
{ Args: { "p_gym": string }; Returns: string
                           },
"_limpiar_profesores":
{ Args: { "p_gym": string }; Returns: undefined
                           },
"_modulos_permisos":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"_pago_online_nuevo":
{ Args: { "p_gym": string,"p_origen": string,"p_plan": string,"p_socio": string,"p_usuario": string }; Returns: Json
                           },
"_permisos_de_fabrica":
{ Args: { "p_clave": string }; Returns: Json
                           },
"_permisos_validos":
{ Args: { "p": Json }; Returns: boolean
                           },
"_precio_aumentado":
{ Args: { "p_porcentaje": number,"p_precio": number,"p_redondeo": number }; Returns: number
                           },
"_promover_espera_fecha":
{ Args: { "p_fecha": string,"p_horario": string }; Returns: undefined
                           },
"_qr_auth_pin":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"_qr_codigo":
{ Args: { "p_sede": string,"p_ventana": number }; Returns: string
                           },
"_qr_codigo_valido":
{ Args: { "p_codigo": string,"p_sede": Omit<Database["public"]['Tables']["sedes"]['Row'], Database["public"]['Tables']["sedes"]['ComputedFields']> }; Returns: boolean
                           },
"_qr_perfil":
{ Args: { "p_socio": string }; Returns: Json
                           },
"_qr_perfil_base":
{ Args: { "p_socio": string }; Returns: Json
                           },
"_qr_registrar":
{ Args: { "p_dispositivo": string,"p_gym": Omit<Database["public"]['Tables']["gyms"]['Row'], Database["public"]['Tables']["gyms"]['ComputedFields']>,"p_sede": string,"p_socio": string }; Returns: Json
                           },
"_qr_socio":
{ Args: { "p_dispositivo": string,"p_token": string }; Returns: {
              "error": string,"gym_id": string,"socio_id": string
            }[]
                           },
"_reservar_clase":
{ Args: { "p_fecha": string,"p_horario": string,"p_origen": string,"p_socio": string,"p_usuario": string }; Returns: undefined
                           },
"_rol_del_gimnasio":
{ Args: { "p_gym": string,"p_rol": string }; Returns: {
              "clave": string | null,
"created_at": string,
"gym_id": string,
"id": string,
"nombre": string,
"permisos": NonNullable<Json>
            }
                          SetofOptions: {
        from: "*"
        to: "roles"
        isOneToOne: true
        isSetofReturn: false
      } },
"_sede_para":
{ Args: { "p_gym": string }; Returns: string
                           },
"_sede_principal":
{ Args: { "p_gym": string }; Returns: string
                           },
"_terminar_congelamiento":
{ Args: { "p_socio": string }; Returns: number
                           },
"_validar_reserva":
{ Args: { "h": Omit<Database["public"]['Tables']["clases_horarios"]['Row'], Database["public"]['Tables']["clases_horarios"]['ComputedFields']>,"p_fecha": string,"s": Omit<Database["public"]['Tables']["socios"]['Row'], Database["public"]['Tables']["socios"]['ComputedFields']> }; Returns: undefined
                           },
"_video_valido":
{ Args: { "p_url": string }; Returns: boolean
                           },
"_yo":
{ Args: Record<PropertyKey, never>; Returns: {
              "activo": boolean,
"apellido": string,
"created_at": string,
"email": string,
"gym_id": string,
"id": string,
"inicio": Json | null,
"invitacion_pendiente": boolean,
"nombre": string,
"rol": string,
"rol_id": string | null,
"sede_actual": string | null,
"sede_id": string | null,
"ultimo_acceso": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "perfiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"abrir_caja":
{ Args: { "p_monto_inicial": number,"p_observaciones"?: string }; Returns: string
                           },
"acreditar_pago_online":
{ Args: { "p_id": string,"p_monto": number,"p_mp_payment_id": string }; Returns: string
                           },
"agregar_empleado_admin":
{ Args: { "p_apellido"?: string,"p_email": string,"p_gym": string,"p_nombre": string,"p_rol"?: string }; Returns: undefined
                           },
"ajustar_stock":
{ Args: { "p_cantidad": number,"p_nota": string,"p_producto": string,"p_tipo": string }; Returns: number
                           },
"anular_compra":
{ Args: { "p_compra": string,"p_motivo": string }; Returns: undefined
                           },
"anular_movimiento":
{ Args: { "p_motivo": string,"p_movimiento": string }; Returns: undefined
                           },
"aplicar_aumentos_pendientes":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"archivar_horario_clase":
{ Args: { "p_activo": boolean,"p_id": string }; Returns: undefined
                           },
"archivar_rutina":
{ Args: { "p_activo": boolean,"p_rutina": string }; Returns: undefined
                           },
"archivar_sede":
{ Args: { "p_activo": boolean,"p_id": string }; Returns: undefined
                           },
"asignar_rutina":
{ Args: { "p_rutina": string,"p_socio": string }; Returns: undefined
                           },
"asistencias_dia_hora":
{ Args: { "p_desde": string }; Returns: {
              "cantidad": number,"dow": number,"hora": number
            }[]
                           },
"borrar_rol":
{ Args: { "p_id": string }; Returns: undefined
                           },
"buscar_socios":
{ Args: { "p_limite"?: number,"p_q": string }; Returns: {
              "activo": boolean,
"alta_qr_en": string | null,
"anonimizado_en": string | null,
"apellido": string,
"apto_vence": string | null,
"avisos_email": boolean,
"clases_restantes": number | null,
"comunidad_visible": boolean,
"congelado_desde": string | null,
"congelado_hasta": string | null,
"created_at": string,
"descuento_id": string | null,
"dni": string,
"email": string,
"emergencia_nombre": string,
"emergencia_telefono": string,
"fecha_alta": string,
"fecha_nacimiento": string | null,
"gym_id": string,
"id": string,
"nombre": string,
"observaciones": string,
"plan_id": string | null,
"telefono": string,
"ultima_asistencia": string | null,
"vencimiento": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "socios"
        isOneToOne: false
        isSetofReturn: true
      } },
"calcular_vencimiento":
{ Args: { "p_actual": string,"p_duracion": number,"p_hoy": string,"p_tipo": string,"p_venc_dia": number,"p_venc_dias": number,"p_venc_tipo": string }; Returns: string
                           },
"cambiar_rol_usuario":
{ Args: { "p_rol": string,"p_usuario": string }; Returns: undefined
                           },
"cancelar_aumento":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancelar_invitacion":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancelar_reserva":
{ Args: { "p_reserva": string }; Returns: undefined
                           },
"cerrar_caja":
{ Args: { "p_caja": string,"p_monto_contado": number,"p_observaciones"?: string }; Returns: number
                           },
"cobrar":
{ Args: { "p_caja"?: string,"p_cliente_id"?: string,"p_descuento"?: string,"p_fecha"?: string,"p_medio": string,"p_monto": number,"p_plan": string,"p_socio": string }; Returns: Json
                           },
"congelar_cuota":
{ Args: { "p_desde": string,"p_dias": number,"p_motivo": string,"p_socio": string }; Returns: undefined
                           },
"crear_gimnasio_admin":
{ Args: { "p_apellido"?: string,"p_direccion"?: string,"p_email": string,"p_email_gym"?: string,"p_localidad"?: string,"p_nombre": string,"p_nombre_gym": string,"p_telefono"?: string }; Returns: string
                           },
"crear_invitacion":
{ Args: { "p_email": string,"p_rol": string }; Returns: string
                           },
"crear_pago_online":
{ Args: { "p_plan": string,"p_socio": string }; Returns: Json
                           },
"duplicar_rutina":
{ Args: { "p_rutina": string }; Returns: string
                           },
"elegir_sede":
{ Args: { "p_sede": string }; Returns: undefined
                           },
"eliminar_ejercicio_biblioteca":
{ Args: { "p_id": string }; Returns: undefined
                           },
"enviar_mensaje":
{ Args: { "p_cuerpo": string,"p_email": boolean,"p_plan": string,"p_publico": string,"p_push": boolean,"p_socios": (string)[],"p_titulo": string }; Returns: Json
                           },
"es_dueno":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"es_superadmin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"frecuencia_socios":
{ Args: Record<PropertyKey, never>; Returns: {
              "previas": number,"recientes": number,"socio_id": string,"ultimos30": number
            }[]
                           },
"gimnasio_suspendido":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"guardar_ejercicio_biblioteca":
{ Args: { "p_grupo": string,"p_musculo"?: string,"p_nombre": string,"p_video": string }; Returns: string
                           },
"guardar_horario_clase":
{ Args: { "p_horario": Json }; Returns: string
                           },
"guardar_inicio":
{ Args: { "p_ocultas": (string)[],"p_orden": (string)[] }; Returns: undefined
                           },
"guardar_link_pago_online":
{ Args: { "p_id": string,"p_link": string,"p_preference": string }; Returns: undefined
                           },
"guardar_meta":
{ Args: { "p_altas": number,"p_ingresos": number }; Returns: undefined
                           },
"guardar_proveedor":
{ Args: { "p_datos": Json,"p_id": string }; Returns: string
                           },
"guardar_rol":
{ Args: { "p_id": string,"p_nombre": string,"p_permisos": Json }; Returns: string
                           },
"guardar_rutina":
{ Args: { "p_rutina": Json }; Returns: string
                           },
"guardar_sede":
{ Args: { "p_sede": Json }; Returns: string
                           },
"importar_socios":
{ Args: { "p_filas": Json }; Returns: Json
                           },
"marcar_asistencia_clase":
{ Args: { "p_estado": string,"p_reservas": (string)[] }; Returns: number
                           },
"mi_gym":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"mi_permiso":
{ Args: { "p_modulo": string }; Returns: string
                           },
"mi_rol":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"mi_sede":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"movimientos_por_dia":
{ Args: { "p_desde": string,"p_hasta"?: string }; Returns: {
              "dia": string,"egresos": number,"ingresos": number
            }[]
                           },
"mp_conectado":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"productos_costos":
{ Args: Record<PropertyKey, never>; Returns: {
              "costo": number,"id": string
            }[]
                           },
"programar_aumento":
{ Args: { "p_categorias": (string)[],"p_desde": string,"p_planes": (string)[],"p_porcentaje": number,"p_redondeo": number }; Returns: string
                           },
"puede_editar":
{ Args: { "p_modulo": string }; Returns: boolean
                           },
"puede_ver":
{ Args: { "p_modulo": string }; Returns: boolean
                           },
"qr_biblioteca":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_clase_cancelar":
{ Args: { "p_dispositivo": string,"p_fecha": string,"p_horario": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_clase_esperar":
{ Args: { "p_dispositivo": string,"p_fecha": string,"p_horario": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_clase_reservar":
{ Args: { "p_dispositivo": string,"p_fecha": string,"p_horario": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_clase_salir_espera":
{ Args: { "p_dispositivo": string,"p_fecha": string,"p_horario": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_clases":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_codigo_pantalla":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"qr_comunidad":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_comunidad_perfil":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_socio": string,"p_token": string }; Returns: Json
                           },
"qr_comunidad_visible":
{ Args: { "p_dispositivo": string,"p_mayor": boolean,"p_pin": string,"p_token": string,"p_visible": boolean }; Returns: Json
                           },
"qr_desvincular":
{ Args: { "p_dispositivo": string }; Returns: undefined
                           },
"qr_entrenamiento_datos":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_entrenamiento_guardar":
{ Args: { "p_datos": Json,"p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_gimnasio":
{ Args: { "p_token": string }; Returns: {
              "activo": boolean,"color_acento": string,"id": string,"logo_url": string,"msg_bienvenida": string,"nombre": string
            }[]
                           },
"qr_ingresar":
{ Args: { "p_codigo"?: string,"p_dispositivo": string,"p_token": string }; Returns: Json
                           },
"qr_medicion_borrar":
{ Args: { "p_dispositivo": string,"p_id": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_medicion_guardar":
{ Args: { "p_datos": Json,"p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_mediciones":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_mensajes":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_mi_progreso":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_pago_online":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_perfil":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_perfil_estado":
{ Args: { "p_dispositivo": string,"p_token": string }; Returns: Json
                           },
"qr_pin_crear":
{ Args: { "p_codigo": string,"p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_productos":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_progreso":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_progreso_mensual":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_push_desuscribir":
{ Args: { "p_dispositivo": string,"p_endpoint": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_push_suscribir":
{ Args: { "p_auth": string,"p_dispositivo": string,"p_endpoint": string,"p_p256dh": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_records":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_regenerar":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"qr_registrar_socio":
{ Args: { "p_apellido": string,"p_codigo"?: string,"p_dni": string,"p_email": string,"p_emergencia_nombre"?: string,"p_emergencia_telefono"?: string,"p_nombre": string,"p_origen"?: string,"p_pin": string,"p_telefono": string,"p_token": string }; Returns: Json
                           },
"qr_rutina_eliminar":
{ Args: { "p_dispositivo": string,"p_id": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_rutina_guardar":
{ Args: { "p_dispositivo": string,"p_pin": string,"p_rutina": Json,"p_token": string }; Returns: Json
                           },
"qr_series_por_ejercicio":
{ Args: { "p_dias"?: number,"p_dispositivo": string,"p_pin": string,"p_token": string }; Returns: Json
                           },
"qr_vincular":
{ Args: { "p_codigo"?: string,"p_dni": string,"p_origen"?: string,"p_token": string }; Returns: Json
                           },
"quitar_de_espera":
{ Args: { "p_espera": string }; Returns: undefined
                           },
"quitar_rutina":
{ Args: { "p_rutina": string,"p_socio": string }; Returns: undefined
                           },
"rechazar_pago_online":
{ Args: { "p_id": string }; Returns: undefined
                           },
"registrar_acceso":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"registrar_asistencia":
{ Args: { "p_socio": string }; Returns: string
                           },
"registrar_asistencia_diferida":
{ Args: { "p_cliente_id": string,"p_fecha": string,"p_sede": string,"p_socio": string }; Returns: Json
                           },
"registrar_aviso":
{ Args: { "p_socio": string,"p_tipo": string }; Returns: undefined
                           },
"registrar_compra":
{ Args: { "p_compra": Json }; Returns: string
                           },
"registrar_contacto_riesgo":
{ Args: { "p_canal": string,"p_socio": string }; Returns: undefined
                           },
"registrar_error":
{ Args: { "p_digest"?: string,"p_mensaje": string,"p_navegador"?: string,"p_origen": string,"p_ruta"?: string,"p_tipo"?: string }; Returns: undefined
                           },
"registrar_movimiento":
{ Args: { "p_caja"?: string,"p_categoria": string,"p_cliente_id"?: string,"p_descripcion": string,"p_fecha"?: string,"p_medio": string,"p_monto": number,"p_sin_caja"?: boolean,"p_tipo": string }; Returns: string
                           },
"reservar_clase":
{ Args: { "p_fecha": string,"p_horario": string,"p_socio": string }; Returns: undefined
                           },
"resumen_movimientos":
{ Args: { "p_desde": string,"p_hasta"?: string }; Returns: {
              "categoria": string,"medio": string,"tipo": string,"total": number
            }[]
                           },
"socio_anonimizar":
{ Args: { "p_confirmacion": string,"p_socio": string }; Returns: undefined
                           },
"socio_codigo_alta":
{ Args: { "p_socio": string }; Returns: string
                           },
"socio_restablecer_pin":
{ Args: { "p_socio": string }; Returns: undefined
                           },
"socio_tiene_pin":
{ Args: { "p_socio": string }; Returns: boolean
                           },
"socios_masivo":
{ Args: { "p_accion": string,"p_plan": string,"p_socios": (string)[] }; Returns: number
                           },
"terminar_congelamiento":
{ Args: { "p_socio": string }; Returns: undefined
                           },
"usar_invitacion":
{ Args: { "p_apellido": string,"p_invitacion": string,"p_nombre": string,"p_usuario": string }; Returns: string
                           },
"validar_invitacion":
{ Args: { "p_codigo": string,"p_email": string }; Returns: {
              "gym_id": string,"gym_nombre": string,"id": string,"rol": string
            }[]
                           },
"vender":
{ Args: { "p_caja"?: string,"p_cliente_id"?: string,"p_fecha"?: string,"p_items": Json,"p_medio": string }; Returns: string
                           },
"ventas_por_producto":
{ Args: { "p_desde": string }; Returns: {
              "producto_id": string,"unidades": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
