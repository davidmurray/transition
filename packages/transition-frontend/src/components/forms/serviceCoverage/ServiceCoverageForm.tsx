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
import InputMultiselect from 'chaire-lib-frontend/lib/components/input/InputMultiselect';
import InputRadio from 'chaire-lib-frontend/lib/components/input/InputRadio';
import InputStringFormatted from 'chaire-lib-frontend/lib/components/input/InputStringFormatted';
import Button from 'chaire-lib-frontend/lib/components/input/Button';
import FormErrors from 'chaire-lib-frontend/lib/components/pageParts/FormErrors';
import { ChangeEventsForm, type ChangeEventsState } from 'chaire-lib-frontend/lib/components/forms/ChangeEventsForm';
import type { EventManager } from 'chaire-lib-common/lib/services/events/EventManager';
import type { MapUpdateLayerEventType } from 'chaire-lib-frontend/lib/services/map/events/MapEventsCallbacks';

import type { RoutingEngineCapabilities } from 'chaire-lib-common/lib/services/routing/RoutingService';
import type ScenarioCollection from 'transition-common/lib/services/scenario/ScenarioCollection';
import type Line from 'transition-common/lib/services/line/Line';
import lineModes from 'transition-common/lib/config/lineModes';
import { _toInteger } from 'chaire-lib-common/lib/utils/LodashExtensions';
import { _toBool } from 'chaire-lib-common/lib/utils/LodashExtensions';
import _toString from 'lodash/toString';
import TransitServiceCoverage, {
    MAX_DISTANCE_FROM_NODES_METERS,
    type TransitServiceCoverageResult,
    type TransitServiceCoverageCalculationAttributes
} from 'transition-common/lib/services/serviceCoverage/TransitServiceCoverage';
import { calculateServiceCoverageMap } from '../../../services/serviceCoverage/ServiceCoverageUtils';

export interface ServiceCoverageFormProps {
    availableRoutingCapabilities?: RoutingEngineCapabilities[];
}

interface ServiceCoverageFormState extends ChangeEventsState<TransitServiceCoverage> {
    scenarioCollection?: ScenarioCollection;
    dataSourceCollection: any;
    scenarioId?: string;
    currentResult?: TransitServiceCoverageResult;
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
            dataSourceCollection: serviceLocator.collectionManager.get('dataSources'),
            scenarioId: undefined,
            coverage,
            currentResult: undefined,
            object: coverage,
            formValues: {},
            errors: [],
            loading: false
        };

        this.onScenarioCollectionUpdate = this.onScenarioCollectionUpdate.bind(this);
        this.onDataSourceCollectionUpdate = this.onDataSourceCollectionUpdate.bind(this);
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
            ...this.state.object.attributes,
            scenarioId
        });
        this.setState({
            scenarioCollection,
            scenarioId,
            coverage,
            object: coverage
        });
    }

    // TODO: Re-use some of the zones code with the accessibility map form instead of copy-pasting
    onDataSourceCollectionUpdate() {
        const dataSourceCollection = serviceLocator.collectionManager.get('dataSources');
        this.setState({ dataSourceCollection });

        // If we previously selected yes for calculating population and then delete all our data sources, the choice widget will disappear while the calculatePopulation value will still be at true.
        // We use this to hard code it to false and the data source name to an empty string if we detect it to be true while there are no data sources.
        if (!dataSourceCollection) {
            return;
        }
        const zonesDataSources = this.getZonesDataSource(dataSourceCollection);
        if (zonesDataSources.length === 0 && this.state.object.attributes.calculatePopulation) {
            this.onValueChange('calculatePopulation', { value: false });
            this.onValueChange('populationDataSourceName', { value: '' });
        }
    }

    updateCoverage(attributes: Partial<TransitServiceCoverageCalculationAttributes>) {
        const coverage = new TransitServiceCoverage({
            ...this.state.object.attributes,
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
        this.onDataSourceCollectionUpdate();

        serviceLocator.eventManager.on('collection.update.scenarios', this.onScenarioCollectionUpdate);
        serviceLocator.eventManager.on('collection.update.dataSources', this.onDataSourceCollectionUpdate);
    }

    componentWillUnmount() {
        serviceLocator.eventManager.off('collection.update.scenarios', this.onScenarioCollectionUpdate);
        serviceLocator.eventManager.off('collection.update.dataSources', this.onDataSourceCollectionUpdate);
    }

    // TODO: Re-use some of the zones code with the accessibility map form instead of copy-pasting
    private getZonesDataSource = (dataSourceCollection: any) => {
        return dataSourceCollection.features
            .filter((source) => {
                return source._attributes.type === 'zones';
            })
            .map((source) => {
                return {
                    value: source._attributes.name,
                    label: source._attributes.name
                };
            });
    };

    async calculateServiceCoverage() {
        const localNonce = (this.calculateServiceCoverageNonce = new Object());
        const isCancelled = () => localNonce !== this.calculateServiceCoverageNonce;
        const coverage = this.state.object;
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
            currentResult: result,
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
        const coverage = this.state.object;
        const allAgencies = serviceLocator.collectionManager.get('agencies');
        const agenciesChoices = allAgencies
            ? allAgencies.features.map((agency) => ({
                value: agency.id,
                label: agency.toString()
            }))
            : [];
        const allLines = serviceLocator.collectionManager.get('lines');
        const linesChoices = allLines
            ? allLines.features.map((line: Line) => {
                const agencyAcronym = allAgencies?.getById(line.attributes.agency_id)?.attributes.acronym;
                return {
                    value: line.id,
                    label: agencyAcronym ? `${line.toString()} (${agencyAcronym})` : line.toString()
                };
            })
            : [];
        const modesChoices = lineModes.map((mode) => ({
            value: mode.value,
            label: this.props.t(`transit:transitLine:modes:${mode.value}`)
        }));
        const polygonCalculationMethods = [
            {
                value: 'buffer',
                label: this.props.t('transit:transitRouting:AccessibilityMapPolygonCalculationMethodBuffer')
            }
        ];
        if (
            this.props.availableRoutingCapabilities?.some(
                ({ methods, modes }) => methods.includes('isochrone') && modes.includes('walking')
            )
        ) {
            polygonCalculationMethods.push({
                value: 'isochrone',
                label: this.props.t('transit:transitRouting:AccessibilityMapPolygonCalculationMethodIsochrone')
            });
        }

        const coverageId = coverage.getId();

        const zonesDataSources = this.getZonesDataSource(this.state.dataSourceCollection);
        const population = this.state.currentResult?.polygons.features[0]?.properties?.populationData?.population;

        return (
            <form id="tr__form-transit-service-coverage" className="apptr__form">
                <h3>{this.props.t('transit:serviceCoverage:ServiceCoverage')}</h3>
                <Collapsible trigger={this.props.t('form:basicFields')} open={true} transitionTime={100}>
                    <InputWrapper label={this.props.t('transit:transitRouting:Scenario')}>
                        <InputSelect
                            id={`formFieldTransitServiceCoverageScenario${coverageId}`}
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
                            id={`formFieldTransitServiceCoverageDistanceFromNodes${coverageId}`}
                            value={this.state.object.attributes.distanceFromNodesMeters ?? undefined}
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
                            id={`formFieldTransitServiceCoveragePolygonCalculationMethod${coverageId}`}
                            value={this.state.object.attributes.polygonCalculationMethod}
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
                    {zonesDataSources.length >= 1 && ( // We only want this widget to appear if we have at least one appropriate data source.
                    <InputWrapper
                        smallInput={true}
                        label={this.props.t('transit:transitRouting:CalculatePopulation')}
                    >
                        <InputRadio
                            id={`formFieldTransitServiceCoverageCalculatePopulation${coverageId}`}
                            value={coverage.attributes.calculatePopulation}
                            sameLine={true}
                            disabled={false}
                            choices={[
                                {
                                    value: true
                                },
                                {
                                    value: false
                                }
                            ]}
                            localePrefix="transit:transitRouting"
                            t={this.props.t}
                            isBoolean={true}
                            onValueChange={(e) =>
                                this.onValueChange('calculatePopulation', {
                                    value: _toBool(e.target.value)
                                })
                            }
                        />
                    </InputWrapper>
                )}
                {zonesDataSources.length >= 1 && coverage.attributes.calculatePopulation && (
                    <InputWrapper label={this.props.t('transit:transitRouting:PopulationDataSourceSelect')}>
                        <InputSelect
                            id={`formFieldTransitServiceCoverageDataSourceSelect${coverageId}`}
                            value={coverage.attributes.populationDataSourceName}
                            choices={zonesDataSources}
                            t={this.props.t}
                            onValueChange={(e) =>
                                this.onValueChange('populationDataSourceName', { value: e.target.value })
                            }
                        />
                    </InputWrapper>
                )}
                </Collapsible>
                <Collapsible trigger={this.props.t('form:advancedFields')} transitionTime={100}>
                    {agenciesChoices.length > 0 && (
                        <div className="apptr__form-input-container">
                            <label className="_flex">{this.props.t('transit:transitScenario:OnlyAgencies')}</label>
                            <InputMultiselect
                                choices={agenciesChoices}
                                t={this.props.t}
                                id={`formFieldTransitServiceCoverageOnlyAgencies${coverageId}`}
                                value={coverage.attributes.only_agencies ?? []}
                                onValueChange={(event) =>
                                    this.updateCoverage({ only_agencies: event.target.value })
                                }
                            />
                        </div>
                    )}
                    {agenciesChoices.length > 0 && (
                        <div className="apptr__form-input-container">
                            <label className="_flex">{this.props.t('transit:transitScenario:ExceptAgencies')}</label>
                            <InputMultiselect
                                choices={agenciesChoices}
                                t={this.props.t}
                                id={`formFieldTransitServiceCoverageExceptAgencies${coverageId}`}
                                value={coverage.attributes.except_agencies ?? []}
                                onValueChange={(event) =>
                                    this.updateCoverage({ except_agencies: event.target.value })
                                }
                            />
                        </div>
                    )}
                    {linesChoices.length > 0 && (
                        <div className="apptr__form-input-container">
                            <label className="_flex">{this.props.t('transit:transitScenario:OnlyLines')}</label>
                            <InputMultiselect
                                choices={linesChoices}
                                t={this.props.t}
                                id={`formFieldTransitServiceCoverageOnlyLines${coverageId}`}
                                value={coverage.attributes.only_lines ?? []}
                                onValueChange={(event) =>
                                    this.updateCoverage({ only_lines: event.target.value })
                                }
                            />
                        </div>
                    )}
                    {linesChoices.length > 0 && (
                        <div className="apptr__form-input-container">
                            <label className="_flex">{this.props.t('transit:transitScenario:ExceptLines')}</label>
                            <InputMultiselect
                                choices={linesChoices}
                                t={this.props.t}
                                id={`formFieldTransitServiceCoverageExceptLines${coverageId}`}
                                value={coverage.attributes.except_lines ?? []}
                                onValueChange={(event) =>
                                    this.updateCoverage({ except_lines: event.target.value })
                                }
                            />
                        </div>
                    )}
                    {modesChoices.length > 0 && (
                        <div className="apptr__form-input-container">
                            <label className="_flex">{this.props.t('transit:transitScenario:OnlyModes')}</label>
                            <InputMultiselect
                                choices={modesChoices}
                                t={this.props.t}
                                id={`formFieldTransitServiceCoverageOnlyModes${coverageId}`}
                                value={coverage.attributes.only_modes ?? []}
                                onValueChange={(event) =>
                                    this.updateCoverage({ only_modes: event.target.value })
                                }
                            />
                        </div>
                    )}
                    {modesChoices.length > 0 && (
                        <div className="apptr__form-input-container">
                            <label className="_flex">{this.props.t('transit:transitScenario:ExceptModes')}</label>
                            <InputMultiselect
                                choices={modesChoices}
                                t={this.props.t}
                                id={`formFieldTransitServiceCoverageExceptModes${coverageId}`}
                                value={coverage.attributes.except_modes ?? []}
                                onValueChange={(event) =>
                                    this.updateCoverage({ except_modes: event.target.value })
                                }
                            />
                        </div>
                    )}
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
                {typeof population === 'number' && (
                    <table className="_statistics">
                        <tbody>
                            <tr>
                                <th>{this.props.t('transit:transitRouting:AccessibilityMapPopulation')}</th>
                                <td>{population.toLocaleString(this.props.i18n.language)}</td>
                            </tr>
                        </tbody>
                    </table>
                )}
            </form>
        );
    }
}

export default withTranslation(['transit', 'main', 'form'])(ServiceCoverageForm);
