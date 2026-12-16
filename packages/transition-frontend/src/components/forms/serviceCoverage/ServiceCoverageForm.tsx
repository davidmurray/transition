/*
 * Copyright 2023, Polytechnique Montreal and contributors
 *
 * This file is licensed under the MIT License.
 * License text available at https://opensource.org/licenses/MIT
 */
import React from 'react';
import Collapsible from 'react-collapsible';
import { withTranslation, type WithTranslation } from 'react-i18next';
import { faCheckCircle } from '@fortawesome/free-solid-svg-icons/faCheckCircle';
import Loader from 'react-spinners/BeatLoader';

import serviceLocator from 'chaire-lib-common/lib/utils/ServiceLocator';
import LoadingPage from 'chaire-lib-frontend/lib/components/pages/LoadingPage';
import InputWrapper from 'chaire-lib-frontend/lib/components/input/InputWrapper';
import InputSelect from 'chaire-lib-frontend/lib/components/input/InputSelect';
import InputStringFormatted from 'chaire-lib-frontend/lib/components/input/InputStringFormatted';
import Button from 'chaire-lib-frontend/lib/components/input/Button';
import FormErrors from 'chaire-lib-frontend/lib/components/pageParts/FormErrors';
import { ChangeEventsForm, type ChangeEventsState } from 'chaire-lib-frontend/lib/components/forms/ChangeEventsForm';
import type { EventManager } from 'chaire-lib-common/lib/services/events/EventManager';
import type { MapUpdateLayerEventType } from 'chaire-lib-frontend/lib/services/map/events/MapEventsCallbacks';

import type { RoutingEngineCapabilities } from 'chaire-lib-common/lib/services/routing/RoutingService';
import type ScenarioCollection from 'transition-common/lib/services/scenario/ScenarioCollection';
import { _toInteger } from 'chaire-lib-common/lib/utils/LodashExtensions';
import _toString from 'lodash/toString';
import TransitServiceCoverage, {
    MAX_DISTANCE_FROM_NODES_METERS,
    TransitServiceCoverageResult,
    type TransitServiceCoverageCalculationAttributes
} from 'transition-common/lib/services/serviceCoverage/TransitServiceCoverage';
import { calculateServiceCoverageMap } from '../../../services/serviceCoverage/ServiceCoverageUtils';

export interface ServiceCoverageFormProps {
    availableCoverageCapabilities?: RoutingEngineCapabilities[];
}

interface ServiceCoverageFormState extends ChangeEventsState<TransitServiceCoverage> {
    scenarioCollection?: ScenarioCollection;
    scenarioId?: string;
    coverage: TransitServiceCoverage;
    errors: string[];
    loading: boolean;
}

class ServiceCoverageForm extends ChangeEventsForm<
    ServiceCoverageFormProps & WithTranslation,
    ServiceCoverageFormState
> {
    calculateServiceCoverageNonce = new Object();

    constructor(props: ServiceCoverageFormProps & WithTranslation) {
        super(props);

        const coverage = new TransitServiceCoverage();
        this.state = {
            scenarioCollection: serviceLocator.collectionManager.get('scenarios'),
            scenarioId: undefined,
            coverage,
            object: coverage,
            formValues: {},
            errors: [],
            loading: false
        };

        this.onScenarioCollectionUpdate = this.onScenarioCollectionUpdate.bind(this);
        this.calculateServiceCoverage = this.calculateServiceCoverage.bind(this);
        this.onResultObtained = this.onResultObtained.bind(this);
    }

    onScenarioCollectionUpdate() {
        const scenarioCollection = serviceLocator.collectionManager.get('scenarios');
        const scenarioId =
            this.state.scenarioId !== undefined &&
            scenarioCollection?.getById(this.state.scenarioId) === undefined
                ? undefined
                : this.state.scenarioId;
        const coverage = new TransitServiceCoverage({
            ...this.state.coverage.attributes,
            scenarioId
        });
        this.setState({
            scenarioCollection,
            scenarioId,
            coverage,
            object: coverage
        });
    }

    updateCoverage(attributes: Partial<TransitServiceCoverageCalculationAttributes>) {
        const coverage = new TransitServiceCoverage({
            ...this.state.coverage.attributes,
            ...attributes
        });
        coverage.validate();
        this.setState({
            coverage,
            object: coverage,
            scenarioId: coverage.attributes.scenarioId,
            errors: coverage.errors
        });
    }

    componentDidMount() {
        this.onScenarioCollectionUpdate();
        serviceLocator.eventManager.on('collection.update.scenarios', this.onScenarioCollectionUpdate);
    }

    componentWillUnmount() {
        serviceLocator.eventManager.off('collection.update.scenarios', this.onScenarioCollectionUpdate);
    }

    async calculateServiceCoverage() {
        const localNonce = (this.calculateServiceCoverageNonce = new Object());
        const isCancelled = () => localNonce !== this.calculateServiceCoverageNonce;
        const coverage = this.state.coverage;
        this.setState({ loading: true, errors: [] });
        try {
            const result = await calculateServiceCoverageMap(coverage, { isCancelled });
            this.onResultObtained(result);
        } catch (error) {
            if (!isCancelled()) {
                this.setState({
                    errors: Array.isArray(error)
                        ? error.map(String)
                        : [error instanceof Error ? error.message : String(error)]
                });
            }
        } finally {
            if (!isCancelled()) {
                this.setState({ loading: false });
            }
        }
    }

    onResultObtained(result: TransitServiceCoverageResult) {
        for (const layerName of ['serviceCoveragePolygons', 'serviceCoveragePolygonStrokes']) {
            (serviceLocator.eventManager as EventManager).emitEvent<MapUpdateLayerEventType>('map.updateLayer', {
                layerName: layerName,
                data: result.polygons
            });
        }

        this.setState({
            loading: false
        });
    }

    render() {
        const { scenarioCollection, scenarioId } = this.state;
        if (!scenarioCollection) {
            return <LoadingPage />;
        }

        const scenarios = scenarioCollection.features.map((scenario) => ({
            value: scenario.id,
            label: scenario.toString(false)
        }));
        const polygonCalculationMethods = [
            {
                value: 'buffer',
                label: this.props.t('transit:transitRouting:AccessibilityMapPolygonCalculationMethodBuffer')
            }
        ];
        if (
            this.props.availableCoverageCapabilities?.some(
                ({ methods, modes }) => methods.includes('isochrone') && modes.includes('walking')
            )
        ) {
            polygonCalculationMethods.push({
                value: 'isochrone',
                label: this.props.t('transit:transitRouting:AccessibilityMapPolygonCalculationMethodIsochrone')
            });
        }

        const coverage = this.state.coverage;

        return (
            <form id="tr__form-transit-service-coverage" className="apptr__form">
                <h3>{this.props.t('transit:serviceCoverage:ServiceCoverage')}</h3>
                <Collapsible trigger={this.props.t('form:basicFields')} open={true} transitionTime={100}>
                    <InputWrapper label={this.props.t('transit:transitRouting:Scenario')}>
                        <InputSelect
                            id="formFieldTransitServiceCoverageScenario"
                            value={scenarioId}
                            choices={scenarios}
                            t={this.props.t}
                            onValueChange={(event) =>
                                this.updateCoverage({ scenarioId: event.target.value || undefined })
                            }
                        />
                    </InputWrapper>
                    <InputWrapper
                        smallInput={true}
                        label={this.props.t('transit:serviceCoverage:ServiceCoverageDistanceFromNodesMeters')}
                    >
                        <InputStringFormatted
                            id="formFieldTransitServiceCoverageDistanceFromNodes"
                            value={this.state.coverage.attributes.distanceFromNodesMeters ?? undefined}
                            onValueUpdated={({ value, valid }) => {
                                if (valid) {
                                    this.updateCoverage({ distanceFromNodesMeters: value });
                                }
                            }}
                            stringToValue={_toInteger}
                            valueToString={_toString}
                            type="number"
                            min={1}
                            max={MAX_DISTANCE_FROM_NODES_METERS}
                        />
                    </InputWrapper>
                    <InputWrapper
                        label={this.props.t('transit:transitRouting:AccessibilityMapPolygonCalculationMethod')}
                    >
                        <InputSelect
                            id="formFieldTransitServiceCoveragePolygonCalculationMethod"
                            value={this.state.coverage.attributes.polygonCalculationMethod}
                            choices={polygonCalculationMethods}
                            noBlank={true}
                            t={this.props.t}
                            onValueChange={(event) =>
                                this.updateCoverage({
                                    polygonCalculationMethod: event.target.value
                                })
                            }
                        />
                    </InputWrapper>
                </Collapsible>
                {this.state.errors.length > 0 && <FormErrors errors={this.state.errors} />}
                <div>
                    <div className="tr__form-buttons-container">
                        {this.state.loading && <Loader size={8} color={'#aaaaaa'} loading={true}></Loader>}
                        {this.state.loading && (
                            <Button
                                iconClass="_icon-alone"
                                label={this.props.t('main:Cancel')}
                                onClick={() => {
                                    this.calculateServiceCoverageNonce = new Object();
                                    console.log('Cancelling');
                                    this.setState({ loading: false });
                                }}
                            />
                        )}
                        <span title={this.props.t('main:Calculate')}>
                            <Button
                                icon={faCheckCircle}
                                iconClass="_icon-alone"
                                label=""
                                onClick={() => {
                                    coverage.validate();
                                    if (coverage.isValid && !this.hasInvalidFields()) {
                                        this.calculateServiceCoverage();
                                    } else {
                                        this.setState({ coverage: coverage });
                                    }
                                }}
                            />
                        </span>
                    </div>
                </div>
            </form>
        );
    }
}

export default withTranslation(['transit', 'main'])(ServiceCoverageForm);
