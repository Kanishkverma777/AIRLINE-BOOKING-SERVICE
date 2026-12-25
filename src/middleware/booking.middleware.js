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

    let rawSeatIds = req.body?.seatIds;
    if (typeof rawSeatIds === 'string') {
        const trimmed = rawSeatIds.trim();
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            try {
                rawSeatIds = JSON.parse(trimmed);
            } catch {
                return sendValidationError(
                    res,
                    'Something went wrong while creating the booking',
                    'seatIds must be a non-empty array of positive integers'
                );
            }
        } else if (trimmed.length > 0) {
            rawSeatIds = trimmed.split(',').map((id) => id.trim());
        } else {
            rawSeatIds = [];
        }
    }

    if (!Array.isArray(rawSeatIds) || rawSeatIds.length === 0) {
        return sendValidationError(
            res,
            'Something went wrong while creating the booking',
            'seatIds must be a non-empty array of positive integers'
        );
    }

    if (!rawSeatIds.every(isPositiveInteger)) {
        return sendValidationError(
            res,
            'Something went wrong while creating the booking',
            'Each seatId must be a positive integer'
        );
    }

    const normalizedSeatIds = rawSeatIds.map(Number);
    if (new Set(normalizedSeatIds).size !== normalizedSeatIds.length) {
        return sendValidationError(
            res,
            'Something went wrong while creating the booking',
            'seatIds must not contain duplicate values'
        );
    }

    if (req.body?.noOfSeats !== undefined && Number(req.body.noOfSeats) !== normalizedSeatIds.length) {
        return sendValidationError(
            res,
            'Something went wrong while creating the booking',
            'noOfSeats must match the number of seatIds'
        );
    }

    req.body.seatIds = normalizedSeatIds;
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
