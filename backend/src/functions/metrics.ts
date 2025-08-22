import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';

const dynamoClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(dynamoClient);

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  console.log('Metrics handler received event:', JSON.stringify(event, null, 2));

  try {
    const tableName = process.env.EVENTS_TABLE;
    if (!tableName) {
      throw new Error('EVENTS_TABLE environment variable not set');
    }

    const now = Date.now();
    const fifteenMinutesAgo = now - (15 * 60 * 1000);
    const oneHourAgo = now - (60 * 60 * 1000);
    const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);

    const totalScan = await docClient.send(new ScanCommand({
      TableName: tableName,
      Select: 'COUNT',
    }));

    const recentEvents = await docClient.send(new QueryCommand({
      TableName: tableName,
      IndexName: 'SourceTimestampIndex',
      KeyConditionExpression: '#source = :source AND #timestamp >= :timestamp',
      ExpressionAttributeNames: {
        '#source': 'source',
        '#timestamp': 'timestamp',
      },
      ExpressionAttributeValues: {
        ':source': 'iot_sensors',
        ':timestamp': fifteenMinutesAgo,
      },
      Select: 'COUNT',
    }));

    const iotEventsLastHour = await docClient.send(new QueryCommand({
      TableName: tableName,
      IndexName: 'SourceTimestampIndex',
      KeyConditionExpression: '#source = :source AND #timestamp >= :timestamp',
      ExpressionAttributeNames: {
        '#source': 'source',
        '#timestamp': 'timestamp',
      },
      ExpressionAttributeValues: {
        ':source': 'iot_sensors',
        ':timestamp': oneHourAgo,
      },
      Select: 'COUNT',
    }));

    const stockEventsLastHour = await docClient.send(new QueryCommand({
      TableName: tableName,
      IndexName: 'SourceTimestampIndex',
      KeyConditionExpression: '#source = :source AND #timestamp >= :timestamp',
      ExpressionAttributeNames: {
        '#source': 'source',
        '#timestamp': 'timestamp',
      },
      ExpressionAttributeValues: {
        ':source': 'stock_market',
        ':timestamp': oneHourAgo,
      },
      Select: 'COUNT',
    }));

    const sensorReadings = await docClient.send(new QueryCommand({
      TableName: tableName,
      IndexName: 'TypeTimestampIndex',
      KeyConditionExpression: '#type = :type AND #timestamp >= :timestamp',
      ExpressionAttributeNames: {
        '#type': 'type',
        '#timestamp': 'timestamp',
      },
      ExpressionAttributeValues: {
        ':type': 'sensor_reading',
        ':timestamp': oneHourAgo,
      },
      Select: 'COUNT',
    }));

    const priceUpdates = await docClient.send(new QueryCommand({
      TableName: tableName,
      IndexName: 'TypeTimestampIndex',
      KeyConditionExpression: '#type = :type AND #timestamp >= :timestamp',
      ExpressionAttributeNames: {
        '#type': 'type',
        '#timestamp': 'timestamp',
      },
      ExpressionAttributeValues: {
        ':type': 'stock_price',
        ':timestamp': oneHourAgo,
      },
      Select: 'COUNT',
    }));

    const metrics = {
      totalEvents: totalScan.Count || 0,
      recentEvents: recentEvents.Count || 0,
      lastHour: {
        iotSensors: iotEventsLastHour.Count || 0,
        stockMarket: stockEventsLastHour.Count || 0,
        sensorReadings: sensorReadings.Count || 0,
        priceUpdates: priceUpdates.Count || 0,
      },
      timeWindows: {
        fifteenMinutes: fifteenMinutesAgo,
        oneHour: oneHourAgo,
        twentyFourHours: twentyFourHoursAgo,
        currentTime: now,
      },
      sources: ['iot_sensors', 'stock_market'],
      eventTypes: ['sensor_reading', 'stock_price'],
    };

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      },
      body: JSON.stringify(metrics),
    };

  } catch (error) {
    console.error('Error in metrics handler:', error);
    
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      }),
    };
  }
};
