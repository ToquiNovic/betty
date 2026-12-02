'use client';

import { useEffect, useState, useCallback } from 'react';
import { useSocket } from '@/components/providers/socket-provider';
import { SensorData } from '@/types';

const MAX_WIDGET_LIVE_HISTORY = 60;

export function useDashboardRealtime(dashboardId: string | null) {
  const { socket, isConnected } = useSocket();
  const [liveReadings, setLiveReadings] = useState<Record<string, SensorData>>({});
  const [liveHistoryBySensor, setLiveHistoryBySensor] = useState<Record<string, SensorData[]>>({});

  useEffect(() => {
    if (!socket || !dashboardId || !isConnected) return;

    // Join all sensor rooms linked to this dashboard
    socket.emit('subscribe:dashboard', { dashboardId });

    const handleSensorData = (data: SensorData) => {
      setLiveReadings((prev) => ({
        ...prev,
        [data.sensorId]: data,
      }));
      setLiveHistoryBySensor((prev) => {
        const current = prev[data.sensorId] || [];
        if (current.some((item) => item.id === data.id)) return prev;
        return {
          ...prev,
          [data.sensorId]: [...current, data].slice(-MAX_WIDGET_LIVE_HISTORY),
        };
      });
    };

    socket.on('sensor:data', handleSensorData);

    return () => {
      socket.off('sensor:data', handleSensorData);
    };
  }, [socket, dashboardId, isConnected]);

  const getReadingForSensor = useCallback(
    (sensorId: string) => {
      return liveReadings[sensorId];
    },
    [liveReadings]
  );

  const getHistoryForSensor = useCallback(
    (sensorId: string) => {
      return liveHistoryBySensor[sensorId] || [];
    },
    [liveHistoryBySensor]
  );

  return {
    liveReadings,
    liveHistoryBySensor,
    getReadingForSensor,
    getHistoryForSensor,
    isConnected,
  };
}
