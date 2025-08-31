import { BaseAdapter, AdapterConfig } from './interfaces';
import { createStockEvent, StockEvent } from '../schemas/event';

export interface StockMarketConfig extends AdapterConfig {
  symbols: string[];
  updateInterval: number;
  marketHours: {
    start: string; // "09:30"
    end: string;   // "16:00"
    timezone: string; // "America/New_York"
  };
  volatility: number; // 0.0 to 1.0
  basePrices: Record<string, number>;
  volumeRange: {
    min: number;
    max: number;
  };
}

interface StockPrice {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  high: number;
  low: number;
  lastUpdate: number;
}

class MarketHours {
  private startHour: number;
  private startMinute: number;
  private endHour: number;
  private endMinute: number;
  private timezone: string;

  constructor(config: { start: string; end: string; timezone: string }) {
    const [startHour, startMinute] = config.start.split(':').map(Number);
    const [endHour, endMinute] = config.end.split(':').map(Number);
    
    this.startHour = startHour;
    this.startMinute = startMinute;
    this.endHour = endHour;
    this.endMinute = endMinute;
    this.timezone = config.timezone;
  }

  isMarketOpen(): boolean {
    const now = new Date();
    
    // Check if it's a weekend (Saturday = 6, Sunday = 0)
    const dayOfWeek = now.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return false;
    }
    
    // For demo purposes, let's also allow market to be "open" during extended hours
    // This will make the demo more interesting by showing stock data
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTime = currentHour * 60 + currentMinute;
    const startTime = this.startHour * 60 + this.startMinute;
    const endTime = this.endHour * 60 + this.endMinute;
    
    // Extended hours: 6 AM to 8 PM for demo purposes
    const extendedStartTime = 6 * 60; // 6:00 AM
    const extendedEndTime = 20 * 60;  // 8:00 PM
    
    return currentTime >= extendedStartTime && currentTime <= extendedEndTime;
  }

  getNextOpenTime(): Date {
    const now = new Date();
    const nextOpen = new Date(now);
    
    // If it's weekend, find next Monday
    const dayOfWeek = now.getDay();
    if (dayOfWeek === 0) { // Sunday
      nextOpen.setDate(now.getDate() + 1); // Monday
    } else if (dayOfWeek === 6) { // Saturday
      nextOpen.setDate(now.getDate() + 2); // Monday
    } else {
      // Weekday - check if market is still open today
      const currentHour = now.getHours();
      const currentMinute = now.getMinutes();
      const currentTime = currentHour * 60 + currentMinute;
      const endTime = this.endHour * 60 + this.endMinute;
      
      if (currentTime < endTime) {
        // Market is still open today, return today's open time
        nextOpen.setHours(this.startHour, this.startMinute, 0, 0);
        return nextOpen;
      } else {
        // Market closed for today, return next weekday
        nextOpen.setDate(now.getDate() + 1);
      }
    }
    
    nextOpen.setHours(this.startHour, this.startMinute, 0, 0);
    return nextOpen;
  }
}

class StockPriceSimulator {
  private prices: Map<string, StockPrice> = new Map();
  private volatility: number;
  private volumeRange: { min: number; max: number };

  constructor(
    symbols: string[],
    basePrices: Record<string, number>,
    volatility: number,
    volumeRange: { min: number; max: number }
  ) {
    this.volatility = volatility;
    this.volumeRange = volumeRange;
    
    symbols.forEach(symbol => {
      const basePrice = basePrices[symbol] || 100;
      this.prices.set(symbol, {
        symbol,
        price: basePrice,
        change: 0,
        changePercent: 0,
        volume: this.generateVolume(),
        high: basePrice,
        low: basePrice,
        lastUpdate: Date.now(),
      });
    });
  }

  updatePrices(): StockPrice[] {
    const updatedPrices: StockPrice[] = [];
    
    this.prices.forEach((price, symbol) => {
      const updatedPrice = this.simulatePriceMovement(price);
      this.prices.set(symbol, updatedPrice);
      updatedPrices.push(updatedPrice);
    });
    
    return updatedPrices;
  }

  private simulatePriceMovement(currentPrice: StockPrice): StockPrice {
    const movement = (Math.random() - 0.5) * 2 * this.volatility;
    const newPrice = Math.max(0.01, currentPrice.price * (1 + movement));
    
    const change = newPrice - currentPrice.price;
    const changePercent = (change / currentPrice.price) * 100;
    
    return {
      ...currentPrice,
      price: newPrice,
      change,
      changePercent,
      volume: this.generateVolume(),
      high: Math.max(currentPrice.high, newPrice),
      low: Math.min(currentPrice.low, newPrice),
      lastUpdate: Date.now(),
    };
  }

  private generateVolume(): number {
    return Math.floor(
      Math.random() * (this.volumeRange.max - this.volumeRange.min) + 
      this.volumeRange.min
    );
  }

  getPrice(symbol: string): StockPrice | undefined {
    return this.prices.get(symbol);
  }

  getAllPrices(): StockPrice[] {
    return Array.from(this.prices.values());
  }
}

export class StockMarketAdapter extends BaseAdapter {
  private simulator: StockPriceSimulator;
  private marketHours: MarketHours;
  private stockConfig: StockMarketConfig;

  constructor(config: StockMarketConfig) {
    super(
      config.name,
      '1.0.0',
      'Simulates real-time stock market data with configurable symbols and market hours',
      config
    );
    
    this.stockConfig = config;
    this.marketHours = new MarketHours(config.marketHours);
    
    const basePrices = config.basePrices || {};
    config.symbols.forEach(symbol => {
      if (!basePrices[symbol]) {
        basePrices[symbol] = 50 + Math.random() * 200;
      }
    });
    
    this.simulator = new StockPriceSimulator(
      config.symbols,
      basePrices,
      config.volatility || 0.02,
      config.volumeRange || { min: 1000, max: 100000 }
    );
  }

  protected async performWork(): Promise<void> {
    if (!this.marketHours.isMarketOpen()) {
      console.log(`Market is closed for ${this.name}. Next open: ${this.marketHours.getNextOpenTime()}`);
      return;
    }

    const updatedPrices = this.simulator.updatePrices();
    
    for (const price of updatedPrices) {
      const event = createStockEvent(
        price.symbol,
        price.price,
        price.change,
        price.changePercent,
        price.volume,
        {
          tags: ['stock_market', 'real_time'],
          priority: Math.abs(price.changePercent) > 5 ? 'high' : 'medium',
        }
      );
      
      await this.emitEvent(event);
    }
  }

  protected validateAdapterConfig(config: AdapterConfig): boolean {
    const stockConfig = config as StockMarketConfig;
    
    if (!stockConfig.symbols || stockConfig.symbols.length === 0) {
      return false;
    }
    
    if (stockConfig.volatility && (stockConfig.volatility < 0 || stockConfig.volatility > 1)) {
      return false;
    }
    
    if (stockConfig.volumeRange) {
      if (stockConfig.volumeRange.min < 0 || stockConfig.volumeRange.max < stockConfig.volumeRange.min) {
        return false;
      }
    }
    
    if (stockConfig.marketHours) {
      const { start, end } = stockConfig.marketHours;
      if (!start || !end) {
        return false;
      }
      
      const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
      if (!timeRegex.test(start) || !timeRegex.test(end)) {
        return false;
      }
    }
    
    return true;
  }

  getCurrentPrices(): StockPrice[] {
    return this.simulator.getAllPrices();
  }

  getPrice(symbol: string): StockPrice | undefined {
    return this.simulator.getPrice(symbol);
  }

  addSymbol(symbol: string, basePrice?: number): void {
    if (!this.stockConfig.symbols.includes(symbol)) {
      this.stockConfig.symbols.push(symbol);
      
      if (basePrice) {
        this.stockConfig.basePrices = this.stockConfig.basePrices || {};
        this.stockConfig.basePrices[symbol] = basePrice;
      }
      
      this.simulator = new StockPriceSimulator(
        this.stockConfig.symbols,
        this.stockConfig.basePrices || {},
        this.stockConfig.volatility || 0.02,
        this.stockConfig.volumeRange || { min: 1000, max: 100000 }
      );
    }
  }

  removeSymbol(symbol: string): void {
    const index = this.stockConfig.symbols.indexOf(symbol);
    if (index > -1) {
      this.stockConfig.symbols.splice(index, 1);
      
      this.simulator = new StockPriceSimulator(
        this.stockConfig.symbols,
        this.stockConfig.basePrices || {},
        this.stockConfig.volatility || 0.02,
        this.stockConfig.volumeRange || { min: 1000, max: 100000 }
      );
    }
  }

  isMarketOpen(): boolean {
    return this.marketHours.isMarketOpen();
  }

  getNextMarketOpen(): Date {
    return this.marketHours.getNextOpenTime();
  }
}

export class StockMarketAdapterFactory {
  static createAdapter(config: StockMarketConfig): StockMarketAdapter {
    return new StockMarketAdapter(config);
  }

  static getDefaultConfig(): StockMarketConfig {
    return {
      name: 'stock_market_adapter',
      enabled: true,
      interval: 5000,
      symbols: ['AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA'],
      updateInterval: 5000,
      marketHours: {
        start: '09:30',
        end: '16:00',
        timezone: 'America/New_York',
      },
      volatility: 0.02, // 2% volatility
      basePrices: {
        AAPL: 150,
        GOOGL: 2800,
        MSFT: 300,
        AMZN: 3300,
        TSLA: 800,
      },
      volumeRange: {
        min: 1000,
        max: 100000,
      },
      maxRetries: 3,
      retryDelay: 1000,
      timeout: 5000,
    };
  }

  static validateConfig(config: StockMarketConfig): boolean {
    const adapter = new StockMarketAdapter(config);
    return adapter.validateConfig(config);
  }
}
