/*
 * Copyright 2026, Polytechnique Montreal and contributors
 *
 * This file is licensed under the MIT License.
 * License text available at https://opensource.org/licenses/MIT
 */
import { EventEmitter } from 'events';
import serviceLocator from 'chaire-lib-common/lib/utils/ServiceLocator';
import * as Status from 'chaire-lib-common/lib/utils/Status';
import TransitServiceCoverage from 'transition-common/lib/services/serviceCoverage/TransitServiceCoverage';
import { calculateServiceCoverageMap } from '../ServiceCoverageUtils';

const socketMock = new EventEmitter();
serviceLocator.addService('socketEventManager', socketMock);

describe('calculateServiceCoverageMap', () => {
    beforeEach(() => {
        socketMock.removeAllListeners();
    });

    test('sends coverage attributes over the socket and resolves the returned result', async () => {
        const coverage = new TransitServiceCoverage({
            scenarioId: 'scenario-id',
            distanceFromNodesMeters: 500,
            only_agencies: ['agency-1'],
            except_agencies: ['agency-2'],
            only_lines: ['line-1'],
            except_lines: ['line-2'],
            only_modes: ['bus'],
            except_modes: ['rail']
        });
        const result = {
            polygons: {
                type: 'FeatureCollection' as const,
                features: []
            }
        };
        socketMock.on('serviceCoverage.calculateWithPolygons', (attributes, callback) => {
            expect(attributes).toEqual(coverage.attributes);
            callback(Status.createOk(result));
        });

        await expect(calculateServiceCoverageMap(coverage)).resolves.toEqual(result);
    });
});
