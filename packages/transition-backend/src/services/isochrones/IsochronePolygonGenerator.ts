/*
 * Copyright 2026, Polytechnique Montreal and contributors
 *
 * This file is licensed under the MIT License.
 * License text available at https://opensource.org/licenses/MIT
 */
import { point as turfPoint } from '@turf/turf';
import type { EventEmitter } from 'events';
import PQueue from 'p-queue';
import type { Feature, MultiPolygon, Polygon } from 'geojson';

import type { IsochroneResults } from 'chaire-lib-common/lib/services/routing/RoutingService';
import routingServiceManager from 'chaire-lib-common/lib/services/routing/RoutingServiceManager';
import { getAvailableRoutingCapabilities } from 'chaire-lib-backend/lib/utils/routing/RoutingCapabilities';
import { unionPolygons } from '../../models/db/geometryUtils.db.queries';

export interface IsochroneCircle {
    center: [number, number];
    radiusKm: number;
}

interface IsochronePolygonGenerationOptions {
    isCancelled?: (() => boolean) | false;
    progressEmitter?: EventEmitter;
    progressEventName?: string;
}

export const generateIsochronePolygonsWithPostGIS = async (
    circles: IsochroneCircle[],
    options: IsochronePolygonGenerationOptions = {}
): Promise<MultiPolygon['coordinates']> => {
    if (circles.length === 0) {
        return [];
    }

    const isCancelled = typeof options.isCancelled === 'function' ? options.isCancelled : () => false;
    const progressEventName = options.progressEventName ?? 'AccessibilityMapPolygonGeneration';
    const emitProgress = (progress: number) =>
        options.progressEmitter?.emit('progress', { name: progressEventName, progress });

    const routingCapabilities = await getAvailableRoutingCapabilities();
    const isochroneEngine = routingCapabilities.find(
        ({ modes, methods }) => modes.includes('walking') && methods.includes('isochrone')
    )?.engine;

    if (!isochroneEngine) {
        throw new Error('Asked to calculate an isochrone polygon, but no suitable routing engine is available.');
    }

    const routingService = routingServiceManager.getRoutingServiceForEngine(isochroneEngine);
    const queueConcurrency = 25;
    const queue = new PQueue({ concurrency: queueConcurrency });
    let completedCount = 0;

    emitProgress(0);
    const results: IsochroneResults[] = await Promise.all(
        circles.map((circle) =>
            queue.add(async () => {
                try {
                    if (isCancelled()) {
                        throw 'Cancelled';
                    }
                    return await routingService.isochrone({
                        engine: isochroneEngine,
                        mode: 'walking',
                        center: turfPoint(circle.center).geometry,
                        distanceContours: [circle.radiusKm]
                    });
                } finally {
                    completedCount++;
                    if (completedCount % queueConcurrency === 0 || completedCount === circles.length) {
                        emitProgress(completedCount / circles.length);
                    }
                }
            })
        )
    );

    const polygons: Feature<Polygon | MultiPolygon>[] = results.flatMap((result) => result.features);
    const coordinates = await unionPolygons(polygons);
    if (coordinates.length === 0) {
        throw new Error('Could not generate a polygon from routing isochrones');
    }

    emitProgress(1);
    return coordinates;
};
