import React, { useState, useEffect, useCallback } from "react";
import { SectionHeader } from "@/components/layout";
import { Button } from "@/components/ui";
import { Alert, LoadError, RowsSkeleton } from "@/components/feedback";
import { RefreshCw } from "lucide-react";

import StatsGrid from "./components/StatsGrid/StatsGrid";
import RecentTicketsCard from "./components/RecentTicketsCard/RecentTicketsCard";
import ContentOverviewCard from "./components/ContentOverviewCard/ContentOverviewCard";
import ActivityLog from "./components/ActivityLog/ActivityLog";

import { getDeveloperMetrics } from "./services/dashboardService";
import "./Dashboard.css";

/**
 * Dashboard — Vista principal del Dashboard de Desarrollador (Developer).
 * Centro de control operativo enfocado en tickets prioritarios, pulso de contenidos LMS
 * y actividad reciente del sistema.
 */
const Dashboard = () => {
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Si falla, se conserva lo último que se vio y se avisa: antes el servicio devolvía ceros
  // y un fallo de red se mostraba como "0 tickets / al día".
  const loadData = useCallback(
    () =>
      getDeveloperMetrics()
        .then((data) => {
          setMetrics(data);
          setError(null);
        })
        .catch((err) => {
          console.error("Error cargando Dashboard de Developer:", err);
          setError("No pudimos cargar las métricas. Revisa tu conexión e inténtalo de nuevo.");
        })
        .finally(() => setIsLoading(false)),
    []
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await loadData();
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (isLoading) {
    return (
      <div className="developer-dashboard-page">
        <SectionHeader title="Panel de desarrollador" />
        <RowsSkeleton label="Cargando métricas operacionales…" />
      </div>
    );
  }

  const tickets = metrics?.tickets || {};

  return (
    <div className="developer-dashboard-page">
      {/* 1. Cabecera operacional: resumen y recarga */}
      <SectionHeader
        badge="Centro de control"
        title="Panel de desarrollador"
        subtitle={new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (letter) => letter.toUpperCase())}
        actions={
          <div className="dashboard-header-actions">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              iconLeft={<RefreshCw size={14} className={isRefreshing ? "spin" : ""} />}
            >
              {isRefreshing ? "Actualizando…" : "Actualizar"}
            </Button>
          </div>
        }
      />

      {error && !metrics && (
        <LoadError title="No pudimos cargar el dashboard" description={error} onRetry={handleRefresh} />
      )}

      {error && metrics && (
        <Alert variant="danger" className="dashboard-error">
          {error}
        </Alert>
      )}

      {metrics && (
        <>
          {/* 2. Métricas clave */}
          <StatsGrid metrics={metrics} />

          {/* 3. Lo operativo: tickets a la izquierda y la actividad a la derecha */}
          <div className="dashboard-main-grid">
            <RecentTicketsCard tickets={tickets.recent || []} />
            <ActivityLog metrics={metrics} />
          </div>

          {/* 4. Pulso informativo */}
          <ContentOverviewCard metrics={metrics} />
        </>
      )}
    </div>
  );
};

export default Dashboard;
