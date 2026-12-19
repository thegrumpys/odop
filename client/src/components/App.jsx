import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { load, loadInitialState, changeUser, changeName, restoreAutoSave, deleteAutoSave } from "../store/actions";
import MainPage from "./MainPage";
import { Button, Modal, Alert } from 'react-bootstrap';
import config from '../config';
import { displaySpinner } from "./Spinner";
import { displayMessage } from "./Message";
import { logUsage } from '../logUsage';
import { startExecute } from './ExecutePanel';
import { useAuth } from './AuthProvider'
import axios from '../axiosConfig';
import logDesignFetchError from '../logDesignFetchError';
import LoginForm from './LoginForm';
import RegisterForm from './RegisterForm';
import ResetPasswordPage from './ResetPasswordPage';
import ChangePasswordPage from './ChangePasswordPage';
import ConfirmPage from './ConfirmPage';
import ResendConfirmationPage from './ResendConfirmationPage';
import ResendChangePasswordPage from './ResendChangePasswordPage';
import AdminUserManagerPage from '../menus/Admin/AdminUserManagerPage';
import AdminCleanupExpiredTokens from '../menus/Admin/AdminCleanupExpiredTokens';
import RequireAuth from './RequireAuth';
import RequireAdmin from './RequireAdmin';

export default function App() {
//  console.log('App');
  const [show, setShow] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);
  const model_user = useSelector((state) => state.user);
  const model_name = useSelector((state) => state.name);
  const model_view = useSelector((state) => state.view);
  const model_type = useSelector((state) => state.model.type);
  const dispatch = useDispatch();
  const { authState } = useAuth();
  const isAuthenticated = authState?.isAuthenticated;
  const didInit = useRef(false);
//  console.log('App','authState=',authState,'isAuthenticated=',isAuthenticated,'didInit=',didInit);

  useEffect(() => {
    if (authState === null || didInit.current) return;
    didInit.current = true;
    if (isAuthenticated) {
      dispatch(changeUser(authState.token));
    }
    if (typeof (Storage) !== "undefined" && localStorage.getItem("autosave") !== null) {
//      console.log('App.useEffect', 'restore "autosave" file')
      promptLoadAutoSave();
    } else {
//      console.log('App.useEffect', 'restore default design','isAuthenticated ? authState.token : undefined=', isAuthenticated ? authState.token : undefined)
      if (config.features.enableDB) {
        loadDefaultDesign(isAuthenticated ? authState.token : undefined);
      } else {
        loadInitialDesign();
      }
    }
    return () => {
//      console.log('App.useEffect','Unmounting ...');
    }
  }, [authState]);

  const promptLoadAutoSave = () => {
//    console.log('App.promptLoadAutoSave');
    setShow(true);
    setShowWelcome(false);
    logUsage('event', 'App', { event_label: 'type: ' + model_type + ' prompt autoSave' });
  }

  const loadAutoSaveDesign = () => {
//    console.log('App.loadAutoSaveDesign');
    setShow(false);
    dispatch(restoreAutoSave());
    dispatch(deleteAutoSave());
    //    console.log('App.loadAutoSaveDesign','model_user=',model_user,'model_type=',model_type,'model_name=',model_name,'model_view=',model_view);
    config.url.prompt = false; // Turn off prompt
    config.url.name = model_name; // Use model name
    config.url.view = model_view; // Use model view
    config.url.type = model_type; // Use model type
    config.url.execute = undefined; // Turn off execute
    logUsage('event', 'Routes', { event_label: 'type: ' + model_type + ' load autoSave ' + model_name });
  }

  const loadDefaultDesign = (user = model_user) => {
//    console.log('App.loadDefaultDesign', 'user=', user, 'config.url.execute=', config.url.execute, 'model_user=', model_user, 'config.url.type=', config.url.type, 'config.url.name=', config.url.name, 'model_view=', model_view);
    setShow(false);
    if (!showWelcome) {
      config.url.execute = undefined; // Turn off execute
    }
    getDesign(user, config.url.type, config.url.name);
    logUsage('event', 'App', { event_label: 'type: ' + config.url.type + ' load defaultDesign ' + config.url.name });
  }

  const loadInitialDesign = () => {
//    console.log('App.loadInitialDesign');
    setShow(false);
    if (!showWelcome) {
      config.url.execute = undefined; // Turn off execute
    }
    const units = config.env.units || 'US';
    dispatch(loadInitialState(config.url.type, units));
    dispatch(changeName('Startup'));
    dispatch(deleteAutoSave());
    logUsage('event', 'App', { event_label: 'type: ' + config.url.type + ' load initialState ' + units });
  }

  const getDesign = (user, type, name) => {
//    console.log('App.getDesign', 'user=', user, 'type=', type, 'name=', name);
    let response;
    let phase = 'fetch';
    displaySpinner(true);
    axios.get('/api/v1/designtypes/' + encodeURIComponent(type) + '/designs/' + encodeURIComponent(name), {
      headers: {
        Authorization: 'Bearer ' + user
      }
    })
      .then(res => {
        response = res;
        phase = 'validate';
        const design = res.data;
        if (design === null || typeof design !== 'object' || Array.isArray(design) ||
            typeof design.type !== 'string' || design.type !== type) {
          throw new Error('Invalid design response from server. Please try again.');
        }
        phase = 'migrate';
        //      console.log('App.getDesign','design=', design);
        var { migrate } = require('../designtypes/' + design.type + '/migrate.js'); // Dynamically load migrate
        //      console.log('App.getDesign','migrate=',migrate);
        var migrated_design = migrate(design);
        //      console.log('App.getDesign','migrated_design=',migrated_design);
        if (migrated_design.jsontype === "ODOP") {
          phase = 'load';
          //        console.log('App.getDesign'.'before load');
          dispatch(load(migrated_design));
          dispatch(changeName(name));
          //        console.log('App.getDesign'.'after load');
          dispatch(deleteAutoSave());
          logUsage('event', 'App', { event_label: 'type: ' + type + ' name: ' + name });
          if (config.url.execute !== undefined) { // Once the design is loaded then you can run the query parameter execute script
            var { getExecuteNames, getDemoNames, getTutorialNames } = require('../designtypes/' + migrated_design.type + '/execute.js');
            var executeNames = [...getExecuteNames(authState?.isAdmin), ...getDemoNames(), ...getTutorialNames()];
            if (executeNames.includes(config.url.execute)) {
              startExecute('Execute : ' + config.url.execute, config.url.execute);
            } else {
              displayMessage('Execute script \'' + config.url.execute + '\' is not available for type \'' + migrated_design.type + '\'.');
            }
          }
        } else {
          displayMessage('Invalid JSON type, function ignored');
        }
      })
      .catch(error => {
        logDesignFetchError(error, response, type, name, 'App', phase);
        displayMessage('Unable to load design \'' + name + '\' for type \'' + type + '\'. Please try again.');
      })
      .finally(() => {
        displaySpinner(false);
      });
  }

  const onContextHelp = () => {
//    console.log('App.onContextHelp');
    window.open('/docs/Help/autoSave.html', '_blank');
  }

  return (
    <>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/" exact="true" element={<MainPage />} />
          <Route path="/login" element={<LoginForm />} />
          <Route path="/register" element={<RegisterForm />} />
          <Route path="/confirm" element={<ConfirmPage />} />
          <Route path="/resend-confirmation" element={<ResendConfirmationPage />} />
          <Route path="/resend-change-password" element={<ResendChangePasswordPage />} />
          <Route path="/admin/user-manager" element={
            <RequireAuth signedOutFallback={
              <Alert variant="info" className="container mt-5">
                <p>Sign in to access User Manager.</p>
                <Link className="alert-link" to="/login">Sign In</Link>
              </Alert>
            }>
              <RequireAdmin><AdminUserManagerPage /></RequireAdmin>
            </RequireAuth>
          } />
          <Route path="/admin/cleanup-expired-tokens" element={<RequireAuth><RequireAdmin><AdminCleanupExpiredTokens /></RequireAdmin></RequireAuth>} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/change-password" element={<ChangePasswordPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      {show && <Modal show={show} onHide={() => (config.features.enableDB ? loadDefaultDesign(authState ? authState.token : model_user) : loadInitialDesign())}>
        <Modal.Header closeButton><Modal.Title>ODOP Design Recovery</Modal.Title></Modal.Header>
        <Modal.Body>
          <Alert variant="info">AutoSave design available. Recover the design?</Alert>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-info" onClick={onContextHelp}>Help</Button>{' '}
          <Button variant="secondary" onClick={() => (config.features.enableDB ? loadDefaultDesign(authState ? authState.token : model_user) : loadInitialDesign())}>No</Button>{' '}
          <Button variant="primary" onClick={loadAutoSaveDesign}>Yes</Button>
        </Modal.Footer>
      </Modal>}
    </>
  );
}
