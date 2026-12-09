# Natillera

Aplicación web para una natillera de ahorro semanal (cada sábado del año).

- **La administradora** registra los aportes en efectivo, los préstamos, los abonos y las multas.
- **Cada socio** entra con su correo y ve **en tiempo real solo lo suyo**: total ahorrado, si está atrasado (sábados y valor), multas pendientes y sus préstamos con saldo e interés a la fecha.

Hecha con Next.js + Firebase (Authentication y Firestore).

## Reglas de negocio

| Concepto | Cómo funciona |
| --- | --- |
| Cuota | Fija por socio, definida al crearlo (se puede editar). |
| Atraso | Cada sábado entre el primer sábado configurado y hoy sin aporte registrado. El sábado actual no cuenta como atraso hasta que pasa. |
| Multas | Valor fijo por sábado atrasado. La administradora las genera desde *Aportes del sábado* (botón **Generar multas**, solo en sábados ya vencidos) y las marca como pagadas en *Multas*. |
| Polla | (En el código y en Firestore se llama `rifas`.) El último sábado de cada mes. Cada participante aporta el valor de la boleta (10.000 por defecto, editable en *Configuración*). Pozo = suma de lo aportado; premio = `floor(pozo × % premio / 100)` (50 % por defecto); el resto es la **reserva**. El ganador debe haber pagado ese mes. A fin de año la reserva acumulada se reparte en proporción a lo que cada socio aportó a la polla, redondeado al peso sin que sobre ni falte nada. |
| Efectivo en mano | Aportes + multas pagadas + intereses cobrados − capital prestado sin devolver + polla (todo lo recaudado − premios ya pagados). |
| Préstamos | Interés mensual simple sobre el saldo de capital, causado por días (mes = 30 días). Ej.: $1.000.000 al 3 % durante 30 días = $30.000. Cada abono separa capital e interés; si el interés se deja vacío se registra el causado a la fecha. |

La lógica está en [src/lib/calculos.ts](src/lib/calculos.ts) y [src/lib/rifas.ts](src/lib/rifas.ts), con pruebas en [tests/calculos.test.ts](tests/calculos.test.ts) y [tests/rifas.test.ts](tests/rifas.test.ts).

## Seguridad: cada socio ve solo lo suyo

Lo garantizan las reglas de Firestore ([firestore.rules](firestore.rules)), no solo la interfaz:

- La administradora tiene el permiso `admin: true` en su cuenta y puede leer y escribir todo.
- Un socio solo puede **leer** documentos cuyo `socioId` sea su propio usuario. No puede escribir nada.
- Polla: todos los socios leen los totales de cada polla (colección `rifas`), pero cada uno solo ve **su** aporte (`rifa_participantes`). Nadie escribe la polla desde el navegador, ni la administradora: se guardan por `/api/rifas`, que exige el permiso de administradora (`requireAdmin`), valida con zod y recalcula el pozo.

Las pruebas de estas reglas están en [tests/reglas.test.ts](tests/reglas.test.ts).

## Puesta en marcha

### 1. Crear el proyecto en Firebase

1. En <https://console.firebase.google.com> crea un proyecto.
2. **Authentication → Método de acceso**: activa *Correo electrónico/contraseña*.
3. **Firestore Database**: créala (modo producción, región `southamerica-east1` o la más cercana).
4. **Configuración del proyecto → Tus apps**: agrega una app web y copia sus valores.
5. **Configuración del proyecto → Cuentas de servicio**: *Generar nueva clave privada* (descarga un JSON).

### 2. Variables de entorno

```bash
cp .env.local.example .env.local
```

Llena los valores del paso anterior. `FIREBASE_PRIVATE_KEY` va entre comillas dobles con los `\n` tal como vienen en el JSON. **No subas este archivo a ningún repositorio.**

### 3. Publicar las reglas de seguridad

```bash
npx firebase login
npx firebase use --add        # elige tu proyecto
npx firebase deploy --only firestore:rules
```

### 4. Crear la cuenta de la administradora

```bash
npm install
npm run set-admin -- admin@correo.com "contraseñaSegura" "Nombre"
```

### 5. Usar la app

```bash
npm run dev
```

Abre <http://localhost:3000>, entra como administradora y:

1. **Configuración**: nombre, año, primer y último sábado, valor de la multa e interés mensual.
2. **Socios**: crea cada socio con su correo, contraseña inicial y cuota semanal. Entrégale sus datos de acceso (puede cambiar la contraseña con *¿Olvidaste tu contraseña?*).
3. **Aportes del sábado**: elige el sábado y presiona *Registrar* por cada socio que pagó.

## Desarrollo local sin proyecto real (emuladores)

Requiere Java 11+ instalado.

```bash
npm run emulators   # Auth + Firestore locales; panel en http://localhost:4000
```

En `.env.local` descomenta el bloque *Desarrollo local con emuladores* y luego:

```bash
npm run set-admin -- admin@demo.com 123456 Admin
npm run dev
```

## Pruebas

```bash
npm test               # lógica de negocio (atrasos, multas, intereses, polla) y permisos de /api/rifas
npm run test:reglas    # reglas de seguridad (levanta el emulador; requiere Java)
```

## Despliegue en Vercel

1. Sube el proyecto a GitHub (sin `.env.local`).
2. Impórtalo en <https://vercel.com> y agrega las mismas variables de `.env.local` (sin las de emuladores).
3. En Firebase → Authentication → Configuración → *Dominios autorizados*, agrega el dominio de Vercel.

## Estructura

```
src/app/login            Inicio de sesión
src/app/mi-cuenta        Vista del socio (tiempo real)
src/app/admin/*          Panel de la administradora
src/app/api/socios       Crea cuentas de socios (solo administradora)
src/app/api/rifas        Crea, edita y borra la polla (solo administradora)
src/app/admin/pollas     Polla: nueva polla, ganador, tabla del año y reparto
src/components/ResumenSocio.tsx   Lo que ve el socio (también lo usa la administradora)
src/lib/calculos.ts      Reglas de negocio
src/lib/rifas.ts         Cálculos de la polla (pozo, premio, reserva, reparto)
src/lib/esquemas.ts      Validación zod
firestore.rules          Seguridad
scripts/set-admin.ts     Da permiso de administradora
```
