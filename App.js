import React, { useState, useEffect } from 'react';
import { Platform, View, Text, TouchableOpacity, SafeAreaView } from 'react-native';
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
import {
  hasPlanModule,
  isSubscriptionActive,
  resolvePlan,
} from './src/config/plans';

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

  const handleEmpresaUpdated = (empresaActualizada) => {
    if (!empresaActualizada) return;
    setUserProfile((prev) =>
      prev
        ? {
            ...prev,
            empresa: empresaActualizada,
            plan: resolvePlan({ empresa: empresaActualizada }),
          }
        : prev
    );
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

  // Bloqueo si la cuenta individual del usuario fue suspendida por el Admin
  if (userProfile.activo === false) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: '#07130D',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 24,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 400,
            backgroundColor: '#FFFFFF',
            borderRadius: 22,
            padding: 28,
            alignItems: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: '800',
              color: '#BE123C',
              letterSpacing: 1,
              marginBottom: 8,
            }}
          >
            CUENTA SUSPENDIDA
          </Text>
          <Text
            style={{
              fontSize: 20,
              fontWeight: '900',
              color: '#17231C',
              textAlign: 'center',
              marginBottom: 10,
            }}
          >
            Acceso deshabilitado
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: '#56645B',
              textAlign: 'center',
              lineHeight: 20,
              marginBottom: 22,
            }}
          >
            Tu cuenta fue suspendida por el administrador de tu empresa. Consultá
            con el encargado si necesitás reactivarla.
          </Text>
          <TouchableOpacity
            style={{
              backgroundColor: '#183B2A',
              paddingVertical: 13,
              paddingHorizontal: 24,
              borderRadius: 12,
              width: '100%',
              alignItems: 'center',
            }}
            onPress={handleLogoutSession}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>
              Volver al inicio de sesión
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Bloqueo automático si la suscripción de la empresa está suspendida o vencida
  if (!isSubscriptionActive(userProfile)) {
    const planActual = resolvePlan(userProfile);
    const nombreEmpresa =
      userProfile?.empresa?.nombre_fantasia || 'Tu empresa';
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: '#07130D',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 24,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 420,
            backgroundColor: '#FFFFFF',
            borderRadius: 22,
            padding: 28,
            alignItems: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: '800',
              color: '#BE123C',
              letterSpacing: 1,
              marginBottom: 8,
            }}
          >
            SUSCRIPCIÓN INACTIVA
          </Text>
          <Text
            style={{
              fontSize: 22,
              fontWeight: '900',
              color: '#17231C',
              textAlign: 'center',
              marginBottom: 10,
            }}
          >
            {nombreEmpresa}
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: '#56645B',
              textAlign: 'center',
              lineHeight: 20,
              marginBottom: 22,
            }}
          >
            El acceso para tu Plan {planActual.nombre} se encuentra temporalmente
            suspendido o vencido. Contactá con soporte para renovar tu suscripción.
          </Text>
          <TouchableOpacity
            style={{
              backgroundColor: '#183B2A',
              paddingVertical: 13,
              paddingHorizontal: 24,
              borderRadius: 12,
              width: '100%',
              alignItems: 'center',
            }}
            onPress={handleLogoutSession}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>
              Volver al inicio de sesión
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const rolId = resolveRoleId(userProfile);
  const esRolDelivery = rolId === ROLE_IDS.DELIVERY || isDeliveryRole(userProfile);
  const puedeUsarDelivery = hasPlanModule(userProfile, 'delivery');

  // Rol admin (id = 2): acceso exclusivo a finanzas y gestión (sin Cocina ni Cajero)
  if (rolId === ROLE_IDS.ADMIN || isAdminOnlyRole(userProfile)) {
    return (
      <BalanceScreen
        userProfile={userProfile}
        onEmpresaUpdated={handleEmpresaUpdated}
      />
    );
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

  // Rol cocinero (id = 4): acceso directo a CocinaScreen (y puede ver Delivery si su plan lo incluye)
  if (rolId === ROLE_IDS.COCINERO || isCocinaRole(userProfile)) {
    return currentView === 'delivery' && puedeUsarDelivery ? (
      <DeliveryScreen
        userProfile={userProfile}
        onNavigateCocina={() => setCurrentView('cocina')}
        onLogout={handleLogoutSession}
      />
    ) : (
      <CocinaScreen
        userProfile={userProfile}
        onNavigateDelivery={
          puedeUsarDelivery ? () => setCurrentView('delivery') : undefined
        }
      />
    );
  }

  if (currentView === 'cocina') {
    return (
      <CocinaScreen
        userProfile={userProfile}
        onSwitchView={() => setCurrentView('cajero')}
        onNavigateDelivery={
          puedeUsarDelivery ? () => setCurrentView('delivery') : undefined
        }
      />
    );
  }

  if (currentView === 'delivery' && puedeUsarDelivery) {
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
      onNavigateDelivery={
        puedeUsarDelivery ? () => setCurrentView('delivery') : undefined
      }
      onEmpresaUpdated={handleEmpresaUpdated}
    />
  );
}
