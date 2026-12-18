/*
 * Copyright 2026, Polytechnique Montreal and contributors
 *
 * This file is licensed under the MIT License.
 * License text available at https://opensource.org/licenses/MIT
 */
import TransitServiceCoverage, {
    DEFAULT_DISTANCE_FROM_NODES_METERS,
    MAX_DISTANCE_FROM_NODES_METERS
} from '../TransitServiceCoverage';

describe('TransitServiceCoverage', () => {
    test('defaults polygon calculation to buffer and validates a complete configuration', () => {
        const routing = new TransitServiceCoverage({
            scenarioId: 'scenario-id',
            distanceFromNodesMeters: 1000
        });

        expect(routing.attributes.polygonCalculationMethod).toBe('buffer');
        expect(routing.validate()).toBe(true);
    });

    test('defaults distance from nodes to 500 meters', () => {
        const routing = new TransitServiceCoverage({ scenarioId: 'scenario-id' });

        expect(routing.attributes.distanceFromNodesMeters).toBe(DEFAULT_DISTANCE_FROM_NODES_METERS);
        expect(routing.validate()).toBe(true);
    });

    test('requires a scenario and a positive distance no greater than the supported maximum', () => {
        const routing = new TransitServiceCoverage({
            distanceFromNodesMeters: MAX_DISTANCE_FROM_NODES_METERS + 1
        });

        expect(routing.validate()).toBe(false);
        expect(routing.errors).toEqual([
            'transit:transitRouting:errors:ScenarioIsMissing',
            'transit:serviceCoverage:errors:DistanceFromNodesIsInvalid'
        ]);
    });
});
