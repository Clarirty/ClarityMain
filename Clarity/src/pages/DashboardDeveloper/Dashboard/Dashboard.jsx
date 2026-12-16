import React, { useState, useEffect, useCallback } from "react";
import { SectionHeader } from "@/components/layout";
import { Button, Badge } from "@/components/ui";
import { Spinner, Alert } from "@/components/feedback";
import { RefreshCw, CheckCircle2 } from "lucide-react";
import { plural } from "@/lib/plural";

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
      <div className="dashboard-loading-container">
        <Spinner size="lg" />
        <span className="dashboard-loading-text">Cargando métricas operacionales…</span>
      </div>
    );
  }

  const tickets = metrics?.tickets || {};
  const pendingCount = tickets.pending ?? 0;
  const urgentCount = tickets.urgentCount ?? 0;

  return (
    <div className="developer-dashboard-page">
      {/* 1. Cabecera operacional: resumen y recarga */}
      <SectionHeader
        badge="Centro de control"
        title="Panel de desarrollador"
        subtitle="Monitoreo operativo de soporte técnico, contenidos y comunidad."
        actions={
          <div className="dashboard-header-actions">
            {metrics && (pendingCount > 0 ? (
              <Badge variant={urgentCount > 0 ? "danger" : "warning"}>
                {plural(pendingCount, "ticket pendiente", "tickets pendientes")}
              </Badge>
            ) : (
              <Badge variant="success">
                <CheckCircle2 size={13} aria-hidden="true" />
                Tickets al día
              </Badge>
            ))}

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

      {error && (
        <Alert variant="danger" className="dashboard-error">
          {error}
        </Alert>
      )}

      {metrics && (
        <>
          {/* 2. Métricas clave */}
          <StatsGrid metrics={metrics} />

          {/* 3. Bandeja de tickets prioritarios */}
          <div className="dashboard-tickets-section">
            <RecentTicketsCard tickets={tickets.recent || []} />
          </div>

          {/* 4. Grilla inferior: pulso LMS y actividad reciente */}
          <div className="dashboard-bottom-grid">
            <ContentOverviewCard metrics={metrics} />
            <ActivityLog metrics={metrics} />
          </div>
        </>
      )}
    </div>
  );
};

export default Dashboard;
