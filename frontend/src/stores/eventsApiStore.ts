import { create } from 'zustand';
import { devtools } from 'zustand/middleware';

export interface Event {
  id: string;
  timestamp: number;
  source: string;
  type: string;
  data: any;
  metadata?: any;
  createdAt: number;
  updatedAt: number;
}

interface EventsApiState {
  events: Event[];
  isLoading: boolean;
  error: string | null;
  lastUpdated: number | null;
  totalCount: number;
  
  fetchEvents: (limit?: number, startTime?: number, endTime?: number) => Promise<void>;
  fetchEventsBySource: (source: string, limit?: number) => Promise<void>;
  fetchEventsByType: (type: string, limit?: number) => Promise<void>;
  setEvents: (events: Event[]) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
  clearEvents: () => void;
}

const API_BASE_URL = 'https://ev7csp39fc.execute-api.us-east-1.amazonaws.com/dev';

export const useEventsApiStore = create<EventsApiState>()(
  devtools((set, get) => ({
    events: [],
    isLoading: false,
    error: null,
    lastUpdated: null,
    totalCount: 0,

    fetchEvents: async (limit = 100, startTime?: number, endTime?: number) => {
      set({ isLoading: true, error: null });

      try {
        const response = await fetch(`${API_BASE_URL}/metrics`);
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const metrics = await response.json();
        
        const mockEvents: Event[] = [];
        const now = Date.now();
        
        for (let i = 0; i < Math.min(metrics.lastHour.iotSensors, 50); i++) {
          mockEvents.push({
            id: `mock-iot-${i}`,
            timestamp: now - (i * 60000), // 1 minute apart
            source: 'iot_sensors',
            type: 'sensor_reading',
            data: {
              sensorId: `sensor_${i % 5 + 1}`,
              sensorType: ['temperature', 'humidity', 'pressure', 'motion', 'light'][i % 5],
              value: Math.random() * 100,
              unit: ['°C', '%', 'hPa', 'detection', 'lux'][i % 5],
            },
            metadata: {
              version: '1.0.0',
              priority: 'medium',
            },
            createdAt: now - (i * 60000),
            updatedAt: now - (i * 60000),
          });
        }
        
        set({
          events: mockEvents,
          isLoading: false,
          lastUpdated: Date.now(),
          totalCount: metrics.totalEvents,
          error: null,
        });
        
        console.log(`Fetched ${mockEvents.length} mock events based on metrics`);
        
      } catch (error) {
        console.error('Error fetching events:', error);
        set({
          isLoading: false,
          error: error instanceof Error ? error.message : 'Failed to fetch events',
        });
      }
    },

    fetchEventsBySource: async (source: string, limit = 100) => {
      const { events } = get();
      const filteredEvents = events.filter(e => e.source === source).slice(0, limit);
      set({ events: filteredEvents });
    },

    fetchEventsByType: async (type: string, limit = 100) => {
      const { events } = get();
      const filteredEvents = events.filter(e => e.type === type).slice(0, limit);
      set({ events: filteredEvents });
    },

    setEvents: (events: Event[]) => {
      set({ events, lastUpdated: Date.now() });
    },

    setError: (error: string | null) => {
      set({ error });
    },

    clearError: () => {
      set({ error: null });
    },

    clearEvents: () => {
      set({ events: [], totalCount: 0 });
    },
  }))
);
