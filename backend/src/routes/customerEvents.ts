import { Router } from 'express';
import { 
    listCustomerEvents, 
    getCustomerEvent, 
    listCustomerEventShows,
    listCustomerEventTheatres 
} from '../controllers/customerDiscoveryController.js';

export const customerEventRouter = Router();

customerEventRouter.get('/', listCustomerEvents);
customerEventRouter.get('/:eventId', getCustomerEvent);
customerEventRouter.get('/:eventId/shows', listCustomerEventShows);
customerEventRouter.get('/:eventId/theatres', listCustomerEventTheatres);
