import type { RoutingEngineCapabilities } from 'chaire-lib-common/lib/services/routing/RoutingService';
import osrmProcessManager from '../processManagers/OSRMProcessManager';
import osrmService from '../osrm/OSRMService';
import valhallaService from '../valhalla/ValhallaService';
import serverConfig from '../../config/server.config';

export const getAvailableRoutingCapabilities = async (): Promise<RoutingEngineCapabilities[]> => {
    const osrmModes = await osrmProcessManager.availableRoutingModes();
    const capabilities: RoutingEngineCapabilities[] = [];

    if (osrmModes.length > 0) {
        capabilities.push({
            engine: 'osrm',
            modes: osrmModes,
            methods: osrmService.getSupportedCalculations()
        });
    }

    const valhallaModes = valhallaService.getAvailableRoutingModes();
    const valhallaEnabled = serverConfig.routing.valhalla?.enabled === true;
    if (valhallaModes.length > 0 && valhallaEnabled) {
        // Only send a ping request if valhalla is enabled. Otherwise, we must wait until the timeout on the HTTP request expires
        // which hangs the backend.
        const valhallaIsAvailable = await valhallaService.isAvailable();
        if (valhallaIsAvailable) {
            capabilities.push({
                engine: 'valhalla',
                modes: valhallaModes,
                methods: valhallaService.getSupportedCalculations()
            });
        }
    }

    return capabilities;
};
