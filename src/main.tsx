import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { createBrowserRouter, Navigate, useLocation } from "react-router";
import { RouterProvider } from "react-router/dom";
import { Toaster } from 'sonner'
import Login from './pages/Login'
import Register from './pages/Register'
import VerificarCodigo from './pages/VerificarCodigo'
import CuentaCreada from './pages/CuentaCreada'
import ProtectedLayout from './components/ProtectedLayout'
import GuestLayout from './components/GuestLayout'
import DashboardLayout from './components/DashboardLayout'
import Dashboard from './pages/Dashboard'
import Pedidos from './pages/Pedidos'
import Pedido from './pages/Pedido'
import Productos from './pages/Productos'
import Stock from './pages/Stock'
import PuntoDeVenta, { PuntoDeVentaPos } from './pages/PuntoDeVenta'
import Facturacion from './pages/Facturacion'
import Sucursales from './pages/Sucursales'
import Impresion from './pages/Impresion'
import { MetodosPago, Entregas, Horarios, Tienda } from './pages/PantallasConfiguracion'
import Modulos from './pages/Modulos'
import CrearTienda from './pages/CrearTienda'
import PrimerosPasos from './pages/PrimerosPasos'
import ConfigurarTienda from './pages/ConfigurarTienda'
import Planes from './pages/Planes'
import AjustesPage from './pages/ajustes'
import Mensajes from './pages/Mensajes'
import Repartidores from './pages/Repartidores'
import { PrinterProvider } from './context/PrinterContext'
import Onboarding from './pages/Onboarding';
import Suscribir from './pages/Suscribir';
import Metricas from './pages/Metricas';

import UpdaterPrompt from './components/UpdaterPrompt';
import PagoLink from './pages/PagoLink';
import ClaimTienda from './pages/ClaimTienda';

import Mesas from './pages/Mesas';
import Ropa from './pages/Ropa';
import AccesoInterno from './pages/AccesoInterno';
import DemoPanel from './pages/DemoPanel';
import { initializeDesktopZoom } from './utils/desktopZoom';

// Tras un deploy, un index.html viejo pide chunks con hash que ya no existen:
// recargamos una vez para traer la versión nueva en vez de romper la ruta.
window.addEventListener('vite:preloadError', (event) => {
  const key = 'piru:chunk-reload'
  try {
    const last = Number(sessionStorage.getItem(key) || 0)
    if (Date.now() - last < 10_000) return
    sessionStorage.setItem(key, String(Date.now()))
  } catch { /* sin storage: recargamos igual */ }
  event.preventDefault()
  window.location.reload()
})

// La guía se carga aparte: el uso de todos los días no la descarga.
const Guia = lazy(() => import('./pages/Guia'))
const ZonasDelivery = lazy(() => import('./pages/ajustes/zonas/ZonasDelivery'))
const GuiaPublica = lazy(() => import('./pages/Guia').then((m) => ({ default: m.GuiaPublica })))


type PantallaMarketing = keyof typeof import('./marketing')
/** Las pantallas de Marketing viven en un chunk aparte: el uso de todos los días no lo descarga. */
const marketing = (pantalla: PantallaMarketing) => async () => ({
  Component: (await import('./marketing'))[pantalla],
})

const router = createBrowserRouter([
  {
    // Sesión corta emitida exclusivamente desde interno/. Fuera de GuestLayout para
    // poder reemplazar una sesión ya abierta en este navegador.
    path: "/acceso-interno",
    element: <AccesoInterno />,
  },
  {
    // La demo de prospección: el botón "Ver tu panel de administrador" de la tienda demo
    // (piru.app/<local>?demo) entra al panel de ese local sin login, con datos de ejemplo.
    path: "/demo/:username",
    element: <DemoPanel />,
  },
  {
    // Página pública de pago por link/QR (sin login): el celular paga lo que la compu muestra.
    path: "/pago/:token",
    element: <PagoLink />,
  },
  {
    // Claim de tienda (onboarding outbound, sin login): el dueño reclama la tienda que Facu le
    // armó verificando su WhatsApp. Fuera de ProtectedLayout, igual que /pago/:token.
    path: "/mi-tienda/:token",
    element: <ClaimTienda />,
  },
  {
    // La guía pública, para compartir. Con sesión lleva a /dashboard/guia.
    path: "/guia",
    element: (
      <Suspense fallback={null}>
        <GuiaPublica />
      </Suspense>
    ),
  },
  {
    // Herramienta del fundador, accesible también con un local ya abierto.
    path: "/RegisterInternoFacu-74c183d9-59b1-4bca-9d12-048c8a2eed94",
    element: <Register />,
  },
  {
    // Registro self-serve ("Crear tienda gratis"), enlazado desde info.piru.app. Fuera de
    // GuestLayout: al crear la cuenta sigue a las preguntas iniciales, no al inicio del panel.
    path: "/crear-tienda",
    element: <CrearTienda />,
  },
  {
    path: "/",
    element: <GuestLayout />,
    children: [
      {
        index: true,
        element: <Navigate to="/login" replace />,
      },
      {
        path: "/login",
        element: <Login />,
      },
      {
        path: "/register",
        element: <Navigate to="/crear-tienda" replace />,
      },
      {
        path: "/register-email",
        element: <Navigate to="/login" replace />,
      },
      {
        path: "/verificar/:id",
        element: <VerificarCodigo />,
      }
    ],
  },
  {
    path: "/pedido/:id",
    element: <ProtectedLayout />,
    children: [
      {
        index: true,
        element: <Pedido />,
      },
    ],
  },
  {
    path: "/bienvenida",
    element: <ProtectedLayout />,
    children: [
      {
        index: true,
        element: <CuentaCreada />
      }
    ]
  },
  {
    // Las dos preguntas que siguen a "Crear tienda gratis" (rubro y entregas): arman la carta de
    // ejemplo. Pantalla completa, fuera del DashboardLayout.
    path: "/configurar-tienda",
    element: <ProtectedLayout />,
    children: [
      {
        index: true,
        element: <ConfigurarTienda />
      }
    ]
  },
  {
    path: "/onboarding",
    element: <ProtectedLayout />,
    children: [
      {
        index: true,
        element: <Onboarding />
      }
    ]
  },
  {
    // Hard paywall: pantalla de "elegí tu plan / pagá" a la que el gate manda a los locales
    // nuevos que completaron el onboarding pero aún no tienen suscripción activa.
    path: "/suscribir",
    element: <ProtectedLayout />,
    children: [
      {
        index: true,
        element: <Suscribir />
      }
    ]
  },
  {
    path: "/dashboard",
    element: <ProtectedLayout />,
    children: [
      {
        path: "/dashboard",
        element: <DashboardLayout />,
        children: [
          {
            index: true,
            element: <Dashboard />,
          },
          {
            path: "metricas",
            element: <Metricas />,
          },
          {
            path: "pedidos",
            element: <Pedidos />,
          },
          {
            path: "pedidos/:id",
            element: <Pedido />,
          },
          {
            path: "pedido/:id",
            element: <Pedido />,
          },
          {
            path: "productos",
            element: <Productos />,
          },
          {
            path: "stock",
            element: <Stock />,
          },
          {
            // Pantalla de cocina (módulo kds). Aparte del bundle principal: trae el drag & drop.
            path: "cocina",
            lazy: async () => ({ Component: (await import('./pages/Cocina')).default }),
          },
          {
            path: "punto-de-venta",
            element: <PuntoDeVentaPos />,
          },
          {
            path: "punto-de-venta/ajustes",
            element: <PuntoDeVenta />,
          },
          {
            path: "facturacion",
            element: <Facturacion />,
          },
          {
            path: "sucursales",
            element: <Sucursales />,
          },
          {
            path: "impresion",
            element: <Impresion />,
          },
          {
            // Métodos de pago, Entregas y zonas, Horarios y Tienda salieron de Ajustes al navbar.
            // `/dashboard/ajustes/<sección>` redirige acá conservando el query (OAuth, `?config=`).
            path: "pagos",
            element: <MetodosPago />,
          },
          {
            path: "entregas",
            element: <Entregas />,
          },
          {
            path: "horarios",
            element: <Horarios />,
          },
          {
            path: "tienda",
            element: <Tienda />,
          },
          {
            path: "ropa",
            element: <Ropa />,
          },
          {
            // Clientes, recompra, días flojos, campañas, puntos y cupones: las tabs
            // viven en el navbar del panel. El layout sólo aporta la paleta y el local.
            path: "marketing",
            lazy: marketing('Layout'),
            children: [
              { index: true, element: <Navigate to="/dashboard/metricas?seccion=clientes" replace /> },
              { path: "recompra", lazy: marketing('Recompra') },
              // Hoy pasó a ser Recompra (tandas de mensajes que arma el dueño cuando quiere).
              { path: "hoy", element: <Navigate to="/dashboard/marketing/recompra" replace /> },
              { path: "dias-flojos", lazy: marketing('Dias') },
              { path: "campanas", lazy: marketing('Campanas') },
              { path: "clientes", lazy: marketing('Clientes') },
              { path: "puntos", lazy: marketing('Puntos') },
              { path: "cupones", lazy: marketing('Cupones') },
              // El resumen y las estadísticas de clientes se unificaron en la tab
              // Estadísticas del panel (ver Metricas.tsx).
              { path: "estadisticas", element: <Navigate to="/dashboard/metricas" replace /> },
              { path: "*", element: <Navigate to="/dashboard/metricas?seccion=clientes" replace /> },
            ],
          },
          {
            // Enlaces guardados de cuando Clientes era su propia pantalla.
            path: "clientes",
            element: <Navigate to="/dashboard/marketing/clientes" replace />,
          },
          {
            path: "mensajes",
            element: <Mensajes />,
          },
          {
            path: "modulos",
            element: <Modulos />,
          },
          {
            // Checklist de las tiendas self-serve (plan de tienda). Ver docs/PLANES_TIENDA.md.
            path: "primeros-pasos",
            element: <PrimerosPasos />,
          },
          {
            path: "planes",
            element: <Planes />,
          },
          {
            path: "mesas",
            element: <Mesas />,
          },
          {
            path: "suscripcion",
            element: <ConfiguracionRedirect seccion="suscripcion" />,
          },
          {
            // Ruta temporal para admins instalados y enlaces previos.
            path: "plan",
            element: <Navigate to="/dashboard/suscripcion" replace />,
          },
          {
            path: "repartidores",
            element: <Repartidores />,
          },
          {
            path: "codigos-descuento",
            element: <Navigate to="/dashboard/marketing/cupones" replace />,
          },
          {
            path: "ajustes",
            element: <AjustesPage />,
          },
          {
            path: "ajustes/:seccion",
            element: <AjustesPage />,
          },
          {
            // Compat: /dashboard/perfil es el redirect_uri de los OAuth (MP y
            // WhatsApp). Redirige a Pagos CONSERVANDO el query (?mp_status,
            // ?code&state=whatsapp) para que la sección Pagos los procese.
            path: "perfil",
            element: <PerfilRedirect />,
          },
        ],
      },
      {
        // Zonas de delivery: el mapa necesita toda la pantalla (sobre todo en el celular).
        path: "entregas/zonas",
        element: (
          <Suspense fallback={null}>
            <ZonasDelivery />
          </Suspense>
        ),
      },
      {
        // Enlaces guardados de cuando Entregas vivía en Ajustes.
        path: "ajustes/entregas/zonas",
        element: <Navigate to="/dashboard/entregas/zonas" replace />,
      },
      {
        // La guía de Marketing, como la del panel: toda la pantalla, dentro de la sesión.
        path: "marketing/guia",
        lazy: marketing('Guia'),
      },
      {
        // La guía ocupa toda la pantalla, sin el menú, pero sigue adentro de la sesión: mientras se
        // lee, el panel sigue recibiendo e imprimiendo pedidos.
        path: "guia",
        element: (
          <Suspense fallback={null}>
            <Guia />
          </Suspense>
        ),
      },
    ],
  },
]);

function PerfilRedirect() {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  if (params.get('state') === 'whatsapp') {
    return <Navigate to={`/dashboard/ajustes/whatsapp${search}`} replace />
  }
  return <Navigate to={`/dashboard/pagos${search}`} replace />
}

function App() {
  return (
    <>
      <RouterProvider router={router} />
      <UpdaterPrompt />
    </>
  );
}


await initializeDesktopZoom()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PrinterProvider>
      <App />
      <Toaster
        position="top-right"
        richColors
        closeButton
        toastOptions={{
          classNames: {
            toast: 'bg-card border border-border shadow-lg',
            title: 'text-foreground font-semibold',
            description: 'text-muted-foreground',
            actionButton: 'bg-primary text-primary-foreground',
            cancelButton: 'bg-muted text-muted-foreground',
          },
        }}
      />
    </PrinterProvider>
  </StrictMode>,
)

function ConfiguracionRedirect({ seccion }: { seccion: string }) {
  const { search } = useLocation()
  return <Navigate to={`/dashboard/ajustes/${seccion}${search}`} replace />
}
