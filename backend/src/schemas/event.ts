import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';

export const EventSchema = z.object({
  id: z.string().uuid(),
  timestamp: z.number().positive(),
  source: z.string().min(1),
  type: z.string().min(1),
  data: z.record(z.any()),
  metadata: z.object({
    version: z.string().default('1.0.0'),
    tags: z.array(z.string()).optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
    correlationId: z.string().optional(),
    userId: z.string().optional(),
  }).optional(),
});

export const StockEventSchema = EventSchema.extend({
  type: z.literal('stock_price'),
  data: z.object({
    symbol: z.string(),
    price: z.number().positive(),
    change: z.number(),
    changePercent: z.number(),
    volume: z.number().positive(),
    marketCap: z.number().positive().optional(),
    high: z.number().positive().optional(),
    low: z.number().positive().optional(),
  }),
});

export const IoTSensorEventSchema = EventSchema.extend({
  type: z.literal('sensor_reading'),
  data: z.object({
    sensorId: z.string(),
    sensorType: z.enum(['temperature', 'humidity', 'pressure', 'motion', 'light']),
    value: z.number(),
    unit: z.string(),
    location: z.object({
      latitude: z.number(),
      longitude: z.number(),
      altitude: z.number().optional(),
    }).optional(),
    batteryLevel: z.number().min(0).max(100).optional(),
    signalStrength: z.number().min(0).max(100).optional(),
  }),
});

export const SportsEventSchema = EventSchema.extend({
  type: z.literal('sports_score'),
  data: z.object({
    sport: z.string(),
    league: z.string(),
    homeTeam: z.string(),
    awayTeam: z.string(),
    homeScore: z.number().min(0),
    awayScore: z.number().min(0),
    period: z.string().optional(),
    timeRemaining: z.string().optional(),
    status: z.enum(['scheduled', 'live', 'final', 'postponed']),
  }),
});

export const SupportedEventSchema = z.union([
  StockEventSchema,
  IoTSensorEventSchema,
  SportsEventSchema,
]);

export type Event = z.infer<typeof EventSchema>;
export type StockEvent = z.infer<typeof StockEventSchema>;
export type IoTSensorEvent = z.infer<typeof IoTSensorEventSchema>;
export type SportsEvent = z.infer<typeof SportsEventSchema>;
export type SupportedEvent = z.infer<typeof SupportedEventSchema>;

export interface EventMetadata {
  version: string;
  tags?: string[];
  priority?: 'low' | 'medium' | 'high';
  correlationId?: string;
  userId?: string;
}

export type EventSource = 'stock_market' | 'iot_sensors' | 'sports_feed' | 'manual';

export enum EventStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  RETRY = 'retry',
}

export interface ReplayConfig {
  startTime: number;
  endTime: number;
  speed: number;
  filters?: {
    sources?: string[];
    types?: string[];
    tags?: string[];
  };
}

export interface EventFilters {
  sources?: string[];
  types?: string[];
  startTime?: number;
  endTime?: number;
  tags?: string[];
  limit?: number;
  offset?: number;
}

export interface EventAggregation {
  count: number;
  sources: Record<string, number>;
  types: Record<string, number>;
  timeRange: {
    start: number;
    end: number;
  };
}

export const validateEvent = (event: unknown): Event => {
  return EventSchema.parse(event);
};

export const validateStockEvent = (event: unknown): StockEvent => {
  return StockEventSchema.parse(event);
};

export const validateIoTSensorEvent = (event: unknown): IoTSensorEvent => {
  return IoTSensorEventSchema.parse(event);
};

export const validateSportsEvent = (event: unknown): SportsEvent => {
  return SportsEventSchema.parse(event);
};

export const validateSupportedEvent = (event: unknown): SupportedEvent => {
  return SupportedEventSchema.parse(event);
};

export const createEvent = (
  source: string,
  type: string,
  data: Record<string, any>,
  metadata?: Partial<EventMetadata>
): Event => {
  return {
    id: uuidv4(),
    timestamp: Date.now(),
    source,
    type,
    data,
    metadata: {
      version: '1.0.0',
      ...metadata,
    },
  };
};

export const createStockEvent = (
  symbol: string,
  price: number,
  change: number,
  changePercent: number,
  volume: number,
  metadata?: Partial<EventMetadata>
): StockEvent => {
  return {
    id: uuidv4(),
    timestamp: Date.now(),
    source: 'stock_market',
    type: 'stock_price',
    data: {
      symbol,
      price,
      change,
      changePercent,
      volume,
    },
    metadata: {
      version: '1.0.0',
      ...metadata,
    },
  };
};

export const createIoTSensorEvent = (
  sensorId: string,
  sensorType: 'temperature' | 'humidity' | 'pressure' | 'motion' | 'light',
  value: number,
  unit: string,
  metadata?: Partial<EventMetadata>
): IoTSensorEvent => {
  return {
    id: uuidv4(),
    timestamp: Date.now(),
    source: 'iot_sensors',
    type: 'sensor_reading',
    data: {
      sensorId,
      sensorType,
      value,
      unit,
    },
    metadata: {
      version: '1.0.0',
      ...metadata,
    },
  };
};
