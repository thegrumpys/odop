import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Button, OverlayTrigger, Tooltip, Accordion, Card, ButtonGroup, InputGroup, Badge, Dropdown, Form } from 'react-bootstrap';
import { getAlertsBySeverity, ERR, WARN, NOTICE, INFO } from './Alerts';
import { logUsage } from '../logUsage';
import SymbolValue from './SymbolValue';
import Value from './Value';
import { changeSystemControlsValue, resetSymbolFlag, saveAutoSave, setSymbolFlag } from '../store/actions';
import { setActiveKey, setCaret, setLevel } from '../store/actions';
import { useAccordionButton } from 'react-bootstrap/AccordionButton';
import { useAuth } from './AuthProvider';
import { DISCRETE, MIN } from '../store/actionTypes';
import { getSizeTypes, getSizes } from '../designtypes/size';

const headerLabelStyle = { backgroundColor: 'rgb(232, 232, 232)' };
const alertButtonStyle = { '--bs-btn-bg': '#fff', '--bs-btn-disabled-bg': '#fff' };

const ContextAwareAccordion = ({ children }) => {
  const activeKey = useSelector((state) => state.alertsSlice.activeKey);
  const level = useSelector((state) => state.alertsSlice.level);
  const dispatch = useDispatch();
  return (
    <Accordion flush className="mb-3" activeKey={activeKey} onSelect={eventKey => {
      if (activeKey === null) { // Is it now Collapsed?
//        console.log('ContextAwareAccordion EXPAND');
        dispatch(setActiveKey('0'));
        dispatch(setCaret("fas fa-caret-down"));
        logUsage('event', 'AlertsAccordion', { event_label: 'Level ' + level + '->' + eventKey + ' expand' });
      } else { // Otherwise it is already Expanded
        if (level !== eventKey) {
//          console.log('ContextAwareAccordion EXPAND');
          dispatch(setActiveKey('0'));
          dispatch(setCaret("fas fa-caret-down"));
          logUsage('event', 'AlertsAccordion', { event_label: 'Level ' + level + '->' + eventKey + ' expand' });
        } else {
//          console.log('ContextAwareAccordion COLLAPSE');
          dispatch(setActiveKey(null));
          dispatch(setCaret("fas fa-caret-right" ));
          logUsage('event', 'AlertsAccordion', { event_label: 'Level ' + level + '->' + eventKey + ' collapse' });
        }
      }
    }}>
      {children}
    </Accordion>
  );
}

function ContextAwareToggle({ children, variant, size, disabled, eventKey, onClick, active, style }) {
//  console.log('AlertsAccordion - Mounting...','variant=',variant,'size=',size,'disabled=',disabled,'eventKey=',eventKey,'onClick=',onClick,'active=',active);
  const decoratedOnClick = useAccordionButton(eventKey, onClick);

  return (
    <Button variant={variant} size={size} disabled={disabled} onClick={decoratedOnClick} active={active} style={style}>
      {children}
    </Button>
  );
}

export default function AlertsAccordion() {
//  console.log('AlertsAccordion - Mounting...');
  const caret = useSelector((state) => state.alertsSlice.caret);
  const level = useSelector((state) => state.alertsSlice.level);
  const model_system_controls = useSelector((state) => state.model.system_controls);
  const model_enable_auto_fix = useSelector((state) => state.model.system_controls.enable_auto_fix);
  const model_enable_auto_search = useSelector((state) => state.model.system_controls.enable_auto_search);
  const model = useSelector((state) => state.model);
  const sizeOptions = getSizeTypes(model, { includeUnavailable: true }).map((name) => ({
    name,
    id: 'auto_std_size_' + name.toLowerCase(),
    checked: Boolean(model.symbol_table.find((symbol) => symbol.name === name).lmin & DISCRETE),
    disabled: getSizes(model, name).length === 0
  }));
  const primarySize = sizeOptions[0];
  const [autoStandardShow, setAutoStandardShow] = useState(false);
  const dispatch = useDispatch();
  const { authState } = useAuth();

  const onHelpButton = (event) => {
//    console.log('AlertsAccordion.onHelpButton', 'event=', event, 'event.target=', event.target, 'event.target.href=', event.target.href);
    logUsage('event', 'AlertsAccordion', { event_label: 'Help button: ' + event.target.href });
    event.preventDefault();
    window.open(event.target.href, '_blank');
  }

  const onAutoFixToggle = () => {
//    console.log('AlertsAccordion.onAutoFixToggle', 'event=', event);
    var copy = Object.assign({}, model_system_controls);
    var label;
    if (copy.enable_auto_fix === 0.0) {
      copy.enable_auto_fix = 1.0;
      label = "enabled";
    } else {
      copy.enable_auto_fix = 0.0;
      label = "disabled";
    }
    dispatch(changeSystemControlsValue(copy));
    logUsage('event', 'AlertsAccordion', { event_label: 'AutoFixToggle ' + label });
  }

  const onAutoSearchToggle = () => {
//    console.log('AlertsAccordion.onAutoSearchToggle', 'event=', event);
    var copy = Object.assign({}, model_system_controls);
    var label;
    if (copy.enable_auto_search === 0.0) {
      copy.enable_auto_search = 1.0;
      label = "enabled";
    } else {
      copy.enable_auto_search = 0.0;
      label = "disabled";
    }
    dispatch(changeSystemControlsValue(copy));
    logUsage('event', 'AlertsAccordion', { event_label: 'AutoSearchToggle ' + label });
  }

  const onAutoStandardSizeToggle = (name, event) => {
    const checked = event.target.checked;
    dispatch(checked ? setSymbolFlag(name, MIN, DISCRETE) : resetSymbolFlag(name, MIN, DISCRETE));
    dispatch(saveAutoSave());
    logUsage('event', 'AlertsAccordion', { event_label: 'AutoStandardSizeToggle ' + name + (checked ? ' enabled' : ' disabled') });
  }

  var line = 1;
  var err_alerts;
  var warn_alerts;
  var notice_alerts;
  var info_alerts;
  var all_alerts = [];
  err_alerts = getAlertsBySeverity(ERR);
  warn_alerts = getAlertsBySeverity(WARN);
  notice_alerts = getAlertsBySeverity(NOTICE);
  info_alerts = getAlertsBySeverity(INFO);
  all_alerts = all_alerts.concat(err_alerts, warn_alerts, notice_alerts, info_alerts)
//  console.log('AlertsAccordion.render', 'err_alerts=', err_alerts, 'warn_alerts=', warn_alerts, 'notice_alerts=', notice_alerts, 'info_alerts=', info_alerts, 'all_alerts=', all_alerts);
  return (
    <>
      <ContextAwareAccordion>
        <Card style={{ backgroundColor: '#eeeeee' }}>
          <Card.Header className="d-flex flex-wrap gap-2 align-items-center">
            <InputGroup as="span" className="w-auto">
              <OverlayTrigger placement="bottom" overlay={
                <Tooltip id="alerts-help" className="tooltip-lg">
                  <p>ALERTS are messages produced in response to design changes.</p>
                  <p>Severity:</p>
                  <ul>
                    <li><b>Err</b> - Error alerts indicate a value outside its validity range.</li>
                    <li><b>Warn</b> - Warning alerts are produced if the relationship between two values is incorrect.</li>
                    <li><b>Notice</b> - Notice alerts summarize violated minimum or maximum constraints.</li>
                    <li><b>Info</b> - Informational alerts highlight other general conditions.</li>
                  </ul>
                  <p>A red "badge" on each Alert button indicates the total number of alerts of this type.
                    Close the Alerts panel by a second click on the same Alerts button.</p>
                </Tooltip>}>
                <InputGroup.Text tabIndex={0} className="fw-bold" style={headerLabelStyle}>Alerts</InputGroup.Text>
              </OverlayTrigger>
              <ButtonGroup>
                <ContextAwareToggle variant="outline-primary" size="sm" style={alertButtonStyle} disabled={all_alerts.length === 0} eventKey={level}
                  onClick={() => dispatch(setLevel(level))}>
                  <span className="pb-3 pe-1"><i className={caret} /></span>
                </ContextAwareToggle>
                <ContextAwareToggle variant="outline-primary" size="sm" style={alertButtonStyle} disabled={all_alerts.length === 0} eventKey={ERR}
                  onClick={() => dispatch(setLevel(ERR))} active={level === ERR || level === WARN || level === NOTICE || level === INFO}>
                  {ERR}&nbsp;{err_alerts.length > 0 ? <Badge bg="danger">{err_alerts.length}</Badge> : ''}
                </ContextAwareToggle>
                <ContextAwareToggle variant="outline-primary" size="sm" style={alertButtonStyle} disabled={all_alerts.length === 0} eventKey={WARN}
                  onClick={() => dispatch(setLevel(WARN))} active={level === WARN || level === NOTICE || level === INFO}>
                  {WARN}&nbsp;{warn_alerts.length > 0 ? <Badge bg="danger">{warn_alerts.length}</Badge> : ''}
                </ContextAwareToggle>
                <ContextAwareToggle variant="outline-primary" size="sm" style={alertButtonStyle} disabled={all_alerts.length === 0} eventKey={NOTICE}
                  onClick={() => dispatch(setLevel(NOTICE))} active={level === NOTICE || level === INFO}>
                  {NOTICE}&nbsp;{notice_alerts.length > 0 ? <Badge bg="danger">{notice_alerts.length}</Badge> : ''}
                </ContextAwareToggle>
                <ContextAwareToggle variant="outline-primary" size="sm" style={alertButtonStyle} disabled={all_alerts.length === 0} eventKey={INFO}
                  onClick={() => dispatch(setLevel(INFO))} active={level === INFO}>
                  {INFO}&nbsp;{info_alerts.length > 0 ? <Badge bg="danger">{info_alerts.length}</Badge> : ''}
                </ContextAwareToggle>
              </ButtonGroup>
            </InputGroup>

            <div className="d-flex flex-wrap gap-2 ms-auto">
              <InputGroup as="span" className="w-auto">
                <OverlayTrigger placement="bottom" overlay={
                  <Tooltip id="auto-fix-help" className="tooltip-lg">
                    <p>When checked, ODOP automatically sets an Independent Variable to Fixed whenever you change its value.</p>
                    <p>When unchecked, changing an Independent Variable's value leaves its Fixed or Free status unchanged.</p>
                    <p>This setting applies only to future value changes. Existing Fixed variables remain Fixed.</p>
                    <p>This setting is equivalent to enable_auto_fix in File : Preferences.</p>                  </Tooltip>}>
                  <InputGroup.Text tabIndex={0} className="fw-bold" style={headerLabelStyle}>Auto Fix</InputGroup.Text>
                </OverlayTrigger>
                <InputGroup.Checkbox id="auto_fix" aria-label="Checkbox for enabling Auto Fix" onChange={onAutoFixToggle} checked={model_enable_auto_fix} />
              </InputGroup>

              <InputGroup as="span" className="w-auto">
                <OverlayTrigger placement="bottom" overlay={
                  <Tooltip id="auto-search-help" className="tooltip-lg">
                    <p>When checked, ODOP automatically performs a Search if a value change makes the design infeasible and you:</p>
                    <ul>
                      <li>Press Enter or Tab</li>
                      <li>Click outside the field containing the changed value</li>
                    </ul>
                    <p>When unchecked, you must manually initiate a Search using a Search (solve) button or the Action : Search (solve) menu entry.</p>
                    <p>This setting applies only to future value changes.</p>
                    <p>This setting is equivalent to enable_auto_search in File : Preferences.</p>
                    <p>For more information, enter <i>AutoSearch</i> in Help lookup (above).</p>                  </Tooltip>}>
                  <InputGroup.Text tabIndex={0} className="fw-bold" style={headerLabelStyle}>Auto Search</InputGroup.Text>
                </OverlayTrigger>
                <InputGroup.Checkbox id="auto_search" aria-label="Checkbox for enabling Auto Search" onChange={onAutoSearchToggle} checked={model_enable_auto_search} />
              </InputGroup>

              {primarySize && (
                <Dropdown as={InputGroup} className="w-auto" role="group" aria-label="Auto Standard" align="end" autoClose="outside"
                  show={autoStandardShow} onToggle={(show) => setAutoStandardShow(show)}>
                  <OverlayTrigger placement="bottom" overlay={
                    <Tooltip id="auto-standard-size-help" className="tooltip-lg">
                      <p>After a Search finds a feasible design, 
                         ODOP automatically tries nearby standard sizes for each checked variable that is Free and has a standard size table.
                         If multiple variables qualify, ODOP tries combinations of their nearby standard sizes. 
                         If none produces a feasible design, ODOP keeps the original feasible design.</p>
                      <p>Enabling a checkbox applies only to future Search and Seek operations.</p>
                      <p>Use the <b>Action : Select Size...</b> dropdown to access the standard-size values.</p>
                      <p>For more information, enter <i>AutoStandard</i> in Help lookup (above).</p>
                    </Tooltip>}>
                    <InputGroup.Text tabIndex={0} className="fw-bold pe-1" style={headerLabelStyle}>Auto Standard</InputGroup.Text>
                  </OverlayTrigger>
                  <Dropdown.Toggle as={InputGroup.Text} id="auto_std_size_options" className="gap-2 ps-1" style={headerLabelStyle}
                    aria-controls="auto_std_size_options_menu">
                    <button type="button" className="btn p-0 border-0" aria-label="Auto Standard size options"
                      aria-expanded={autoStandardShow} aria-controls="auto_std_size_options_menu">{primarySize.name}</button>
                    <Form.Check.Input type="checkbox" id={primarySize.id} className="mt-0" aria-label={"Auto Standard " + primarySize.name}
                      checked={primarySize.checked} disabled={primarySize.disabled}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => onAutoStandardSizeToggle(primarySize.name, event)} />
                  </Dropdown.Toggle>
                  <Dropdown.Menu id="auto_std_size_options_menu" className="p-2" renderOnMount>
                    {sizeOptions.map(({ name, id, checked, disabled }, index) => {
                      const menuId = index === 0 ? id + '_menu' : id;
                      return (
                        <InputGroup key={name} as="span" className={"w-100" + (index < sizeOptions.length - 1 ? " mb-1" : "")}>
                          <InputGroup.Text as="label" htmlFor={menuId} className="flex-grow-1" style={headerLabelStyle}>{name}</InputGroup.Text>
                          <InputGroup.Checkbox id={menuId} checked={checked} disabled={disabled}
                            onChange={(event) => onAutoStandardSizeToggle(name, event)} />
                        </InputGroup>
                      );
                    })}
                  </Dropdown.Menu>
                </Dropdown>
              )}
            </div>
          </Card.Header>
          {(level === ERR && (err_alerts.length > 0)) ||
            (level === WARN && (err_alerts.length > 0 || warn_alerts.length > 0)) ||
            (level === NOTICE && (err_alerts.length > 0 || warn_alerts.length > 0 || notice_alerts.length > 0)) ||
            (level === INFO && (err_alerts.length > 0 || warn_alerts.length > 0 || notice_alerts.length > 0 || info_alerts.length > 0)) ?
            <Accordion.Collapse eventKey="0">
              <Card.Body>
                <table className="col-12">
                  <thead>
                    <tr key="0">
                      <th>
                        <OverlayTrigger placement="top" overlay={<Tooltip>
                          Alert number<br />
                          Alerts are sorted by Severity
                        </Tooltip>}>
                          <span>#</span>
                        </OverlayTrigger>
                      </th>
                      <th>
                        <OverlayTrigger placement="bottom" overlay={<Tooltip className="tooltip-lg">
                          <p className="text-start">Severity:</p>
                          <ul>
                            <li><b>Err</b> - Error alerts indicate a value outside its validity range.</li>
                            <li><b>Warn</b> - Warning alerts are produced if the relationship between two values is incorrect.</li>
                            <li><b>Notice</b> - Notice alerts summarize violated minimum or maximum constraints.</li>
                            <li><b>Info</b> - Informational alerts highlight other general conditions.</li>
                          </ul>
                        </Tooltip>}>
                          <span>Severity</span>
                        </OverlayTrigger>
                      </th>
                      <th>
                        <OverlayTrigger placement="top" overlay={<Tooltip>
                          Brief summary of alert<br />
                          Font tracks Severity
                        </Tooltip>}>
                          <span>Message</span>
                        </OverlayTrigger>
                      </th>
                      <th>
                        <OverlayTrigger placement="top" overlay={<Tooltip>
                          Name of associated variable
                        </Tooltip>}>
                          <span>Name</span>
                        </OverlayTrigger>
                      </th>
                      <th>
                        <OverlayTrigger placement="top" overlay={<Tooltip>
                          Use entry field below to change value of the associated variable or constraint.<br />
                          Where possible, the color below tracks design feasibility.
                        </Tooltip>}>
                          <span>Value</span>
                        </OverlayTrigger>
                      </th>
                      <th>
                        <OverlayTrigger placement="top" overlay={<Tooltip>
                          Use "Help" button below to see details of a specific alert
                        </Tooltip>}>
                          <span>Details</span>
                        </OverlayTrigger>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(level === ERR || level === WARN || level === NOTICE || level === INFO) &&
                      err_alerts.map((entry, index) => {
//                        console.log('AlertsAccordion.render entry=',entry,'line=',line);
                        var hidden = authState.isAdmin                ? false : (entry.element === undefined ? false : entry.element.hidden);
                        var match = null;
                        if (entry.help_url !== undefined) {
                          match = entry.help_url.match(/\[(.*)\]\((.*)\)/);
                        }
                        return (
                          (entry.element === undefined || (entry.element !== undefined && !hidden)) &&
                          <tr key={line}>
                            <td>{line++}</td>
                            <td className={entry.className}>{entry.severity}</td>
                            <td className={entry.className}>{entry.message}</td>
                            <td>{entry.name}</td>
                            {entry.element !== undefined && !hidden && <SymbolValue key={entry.element.name} element={entry.element} index={index} valueName={entry.valueName} />}
                            {entry.element === undefined && entry.value !== undefined && <Value id={entry.name} value={entry.value} />}
                            {entry.element === undefined && entry.value === undefined && <td></td>}
                            <td>{match !== null ? <Button variant="outline-info" href={match[2]} onClick={onHelpButton}>{match[1]}</Button> : ''}</td>
                          </tr>
                        );
                      })}
                    {(level === WARN || level === NOTICE || level === INFO) &&
                      warn_alerts.map((entry, index) => {
//                        console.log('AlertsAccordion.render entry=',entry,'line=',line);
                        var hidden = authState.isAdmin ? false : (entry.element === undefined ? false : entry.element.hidden);
                        var match = null;
                        if (entry.help_url !== undefined) {
                          match = entry.help_url.match(/\[(.*)\]\((.*)\)/);
                        }
                        return (
                          (entry.element === undefined || (entry.element !== undefined && !hidden)) &&
                          <tr key={line}>
                            <td>{line++}</td>
                            <td className={entry.className}>{entry.severity}</td>
                            <td className={entry.className}>{entry.message}</td>
                            <td>{entry.name}</td>
                            {entry.element !== undefined && !hidden && <SymbolValue key={entry.element.name} element={entry.element} index={index} valueName={entry.valueName} />}
                            {entry.element === undefined && entry.value !== undefined && <Value id={entry.name} value={entry.value} />}
                            {entry.element === undefined && entry.value === undefined && <td></td>}
                            <td>{match !== null ? <Button variant="outline-info" href={match[2]} onClick={onHelpButton}>{match[1]}</Button> : ''}</td>
                          </tr>
                        );
                      })}
                    {(level === NOTICE || level === INFO) &&
                      notice_alerts.map((entry, index) => {
//                        console.log('AlertsAccordion.render entry=',entry,'line=',line);
                        var hidden = authState.isAdmin ? false : (entry.element === undefined ? false : entry.element.hidden);
                        var match = null;
                        if (entry.help_url !== undefined) {
                          match = entry.help_url.match(/\[(.*)\]\((.*)\)/);
                        }
                        return (
                          (entry.element === undefined || (entry.element !== undefined && !hidden)) &&
                          <tr key={line}>
                            <td>{line++}</td>
                            <td className={entry.className}>{entry.severity}</td>
                            <td className={entry.className}>{entry.message}</td>
                            <td>{entry.name}</td>
                            {entry.element !== undefined && !hidden && <SymbolValue key={entry.element.name} element={entry.element} index={index} valueName={entry.valueName} />}
                            {entry.element === undefined && entry.value !== undefined && <Value id={entry.name} value={entry.value} />}
                            {entry.element === undefined && entry.value === undefined && <td></td>}
                            <td>{match !== null ? <Button variant="outline-info" href={match[2]} onClick={onHelpButton}>{match[1]}</Button> : ''}</td>
                          </tr>
                        );
                      })}
                    {(level === INFO) &&
                      info_alerts.map((entry, index) => {
//                        console.log('AlertsAccordion.render entry=',entry,'line=',line);
                        var hidden = authState.isAdmin ? false : (entry.element === undefined ? false : entry.element.hidden);
                        var match = null;
                        if (entry.help_url !== undefined) {
                          match = entry.help_url.match(/\[(.*)\]\((.*)\)/);
                        }
                        return (
                          (entry.element === undefined || (entry.element !== undefined && !hidden)) &&
                          <tr key={line}>
                            <td>{line++}</td>
                            <td className={entry.className}>{entry.severity}</td>
                            <td className={entry.className}>{entry.message}</td>
                            <td>{entry.name}</td>
                            {entry.element !== undefined && !hidden && <SymbolValue key={entry.element.name} element={entry.element} index={index} valueName={entry.valueName} />}
                            {entry.element === undefined && entry.value !== undefined && <Value id={entry.name} value={entry.value} />}
                            {entry.element === undefined && entry.value === undefined && <td></td>}
                            <td>{match !== null ? <Button variant="outline-info" href={match[2]} onClick={onHelpButton}>{match[1]}</Button> : ''}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </Card.Body>
            </Accordion.Collapse>
            :
            ''}
        </Card>
      </ContextAwareAccordion>
    </>
  );
}
