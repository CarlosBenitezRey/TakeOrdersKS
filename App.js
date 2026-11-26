import React, { useState, useEffect } from 'react';
import { Platform } from 'react-native';
import authService from './src/services/AuthService';
import LoginScreen from './src/screens/LoginScreen';
import CajeroScreen from './src/screens/CajeroScreen';
import CocinaScreen from './src/screens/CocinaScreen';
import DeliveryScreen from './src/screens/DeliveryScreen';
import BalanceScreen from './src/screens/admin/BalanceScreen';
import PremiumLoader from './src/components/PremiumLoader';
import {
  ROLE_IDS,
  resolveRoleId,
  isDeliveryRole,
  isCocinaRole,
  isAdminOnlyRole,
} from './src/config/roles';

// Eliminar el borde/outline azul por defecto del navegador al hacer foco en inputs
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const styleId = 'takeorders-no-focus-outline';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      input, textarea, select {
        outline: none !important;
        outline-style: none !important;
        outline-width: 0 !important;
      }
      input:focus, input:focus-visible,
      textarea:focus, textarea:focus-visible,
      select:focus, select:focus-visible {
        outline: none !important;
        outline-style: none !important;
        outline-width: 0 !important;
      }
      input:-webkit-autofill,
      input:-webkit-autofill:hover,
      input:-webkit-autofill:focus,
      input:-webkit-autofill:active {
        -webkit-box-shadow: 0 0 0 1000px #F7F9F7 inset !important;
        box-shadow: 0 0 0 1000px #F7F9F7 inset !important;
        -webkit-text-fill-color: #17231C !important;
        caret-color: #17231C !important;
        border-radius: 13px !important;
      }
    `;
    document.head.appendChild(style);
  }
}

export default function App() {
  const [session, setSession] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [currentView, setCurrentView] = useState('cajero'); // 'cajero' | 'cocina' | 'delivery'

  useEffect(() => {
    // 1. Recuperar sesión activa al abrir la app
    authService.getSesionActual().then((session) => {
      setSession(session);
      if (session) {
        cargarPerfil(
          session.user.id,
          session.user.email,
          session.user.user_metadata
        );
      } else {
        setCheckingAuth(false);
      }
    });

    // 2. Escuchar cambios de estado de autenticación (login, logout, token refresh)
    const subscription = authService.suscribirCambiosAuth((_event, session) => {
      setSession(session);
      if (session) {
        cargarPerfil(
          session.user.id,
          session.user.email,
          session.user.user_metadata
        );
      } else {
        setUserProfile(null);
        setCheckingAuth(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const cargarPerfil = async (userId, userEmail, userMeta = null) => {
    try {
      const perfil = await authService.cargarPerfil(userId, userEmail, userMeta);
      setUserProfile(perfil);
    } catch (error) {
      console.warn('Error al cargar perfil en App.js:', error.message);
    } finally {
      setCheckingAuth(false);
    }
  };

  const handleLoginSuccess = (perfil) => {
    setUserProfile(perfil);
  };

  const handleLogoutSession = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.warn('Error al cerrar sesión en App.js:', error.message);
    } finally {
      setSession(null);
      setUserProfile(null);
      setCurrentView('cajero');
    }
  };

  // Splash loader mientras se recupera el estado de sesión
  if (checkingAuth) {
    return (
      <PremiumLoader
        fullScreen
        message="Preparando tu espacio de trabajo"
        detail="Validando sesión y permisos"
      />
    );
  }

  // Mostrar login si no hay perfil de usuario
  if (!userProfile) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  const rolId = resolveRoleId(userProfile);
  const esRolDelivery = rolId === ROLE_IDS.DELIVERY || isDeliveryRole(userProfile);

  // Rol admin (id = 2): acceso exclusivo a finanzas y gestión (sin Cocina ni Cajero)
  if (rolId === ROLE_IDS.ADMIN || isAdminOnlyRole(userProfile)) {
    return <BalanceScreen userProfile={userProfile} />;
  }

  // Rol delivery (id = 5): acceso exclusivo a DeliveryScreen (sin botones Cajero ni Cocina)
  if (esRolDelivery) {
    return (
      <DeliveryScreen
        userProfile={userProfile}
        onLogout={handleLogoutSession}
      />
    );
  }

  // Rol cocinero (id = 4): acceso directo a CocinaScreen (y puede ver Delivery)
  if (rolId === ROLE_IDS.COCINERO || isCocinaRole(userProfile)) {
    return currentView === 'delivery' ? (
      <DeliveryScreen
        userProfile={userProfile}
        onNavigateCocina={() => setCurrentView('cocina')}
        onLogout={handleLogoutSession}
      />
    ) : (
      <CocinaScreen
        userProfile={userProfile}
        onNavigateDelivery={() => setCurrentView('delivery')}
      />
    );
  }

  if (currentView === 'cocina') {
    return (
      <CocinaScreen
        userProfile={userProfile}
        onSwitchView={() => setCurrentView('cajero')}
        onNavigateDelivery={() => setCurrentView('delivery')}
      />
    );
  }

  if (currentView === 'delivery') {
    return (
      <DeliveryScreen
        userProfile={userProfile}
        onNavigateCajero={() => setCurrentView('cajero')}
        onNavigateCocina={() => setCurrentView('cocina')}
        onLogout={handleLogoutSession}
      />
    );
  }

  return (
    <CajeroScreen
      userProfile={userProfile}
      onSwitchView={() => setCurrentView('cocina')}
      onNavigateDelivery={() => setCurrentView('delivery')}
    />
  );
}
