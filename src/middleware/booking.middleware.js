const { StatusCodes } = require('http-status-codes');
const { errorResponse } = require('../utils/common');
const AppError = require('../utils/errors/app.error');

function isPositiveInteger(value) {
    const num = Number(value);
    return (
        value !== undefined &&
        value !== null &&
        value !== '' &&
        typeof value !== 'boolean' &&
        Number.isInteger(num) &&
        num > 0
    );
}

function sendValidationError(res, message, explanation) {
    return res
        .status(StatusCodes.BAD_REQUEST)
        .json({
            ...errorResponse,
            message,
            error: new AppError([explanation], StatusCodes.BAD_REQUEST),
        });
}

function validateCreateRequest(req, res, next) {
    if (!isPositiveInteger(req.body?.flightId)) {
        return sendValidationError(
            res,
            'Something went wrong while creating the booking',
            'flightId must be a positive integer'
        );
    }

    if (!isPositiveInteger(req.body?.userId)) {
        return sendValidationError(
            res,
            'Something went wrong while creating the booking',
            'userId must be a positive integer'
        );
    }

    if (!isPositiveInteger(req.body?.noOfSeats)) {
        return sendValidationError(
            res,
            'Something went wrong while creating the booking',
            'noOfSeats must be a positive integer'
        );
    }

    next();
}

function validatePaymentRequest(req, res, next) {
    if (!isPositiveInteger(req.body?.bookingId)) {
        return sendValidationError(
            res,
            'Something went wrong while processing the payment',
            'bookingId must be a positive integer'
        );
    }

    if (!isPositiveInteger(req.body?.userId)) {
        return sendValidationError(
            res,
            'Something went wrong while processing the payment',
            'userId must be a positive integer'
        );
    }

    const rawCost = req.body?.totalCost;
    const totalCost = Number(rawCost);
    if (
        rawCost === undefined ||
        rawCost === null ||
        rawCost === '' ||
        typeof rawCost === 'boolean' ||
        !Number.isFinite(totalCost) ||
        totalCost <= 0
    ) {
        return sendValidationError(
            res,
            'Something went wrong while processing the payment',
            'totalCost must be a positive number'
        );
    }

    const email = req.body?.recipientEmail;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (typeof email !== 'string' || !emailRegex.test(email.trim())) {
        return sendValidationError(
            res,
            'Something went wrong while processing the payment',
            'recipientEmail must be a valid email address'
        );
    }

    next();
}

module.exports = {
    validateCreateRequest,
    validatePaymentRequest,
};
