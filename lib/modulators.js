export class ConstantModulator {
    constructor(val, gap = 0, inverted = false) {
        this.type = 'constant';
        this.val = val;
        this.gap = gap;
        this.inverted = inverted;
    }

    mod(d) {
        let interval = this.val + this.gap;

        let m = (d % interval);
        if(m < this.val) m = m / this.val;
        else m = 0;
        // let m = (d % this.val) / this.val;
        if(this.inverted) m = 1 - m;
        return m;
    }
}

export class FlippingConstantModulator {
    // sort of like a triangle wave
    constructor(val, gap = 0, inverted = false) {
        this.type = 'flipping_constant';
        this.val = val;
        this.gap = gap;
        this.inverted = inverted;
    }

    mod(d) {
        let interval = this.val + this.gap;

        let steps = Math.floor(d / interval);
        let m = (d % interval);
        if(m < this.val) m = m / this.val;
        else m = 0;

        // let steps = Math.floor(d / this.val);
        // let m = (d % this.val) / this.val;
        if(this.inverted) m = 1 - m;
        return (steps % 2 === 0) ? m : 1 - m;
    }
}

export class FalloffModulator {
    // Idea: modulator changes with distance
    constructor(val, rate, gap = 0, inverted = false) {
        this.type = 'falloff';
        this.val = val;
        this.rate = rate;
        this.gap = gap;
        this.inverted = inverted;
    }

    mod(d) {
        let interval = this.val + this.gap;

        let steps = 1 + d / interval;

        let adj_val = this.val * (steps * this.rate);
        let adj_gap = this.gap * (steps * this.rate);
        let adj_interval = adj_val + adj_gap;

        let m = (d % adj_interval);
        if(m < adj_val) m = m / adj_val;
        else m = 0;

        // let steps = 1 + (d / this.val);
        // let adj_val = this.val * (steps * this.rate);
        // let m = (d % adj_val) / adj_val;
        if(this.inverted) m = 1 - m;
        return m;
    }
}

export class BinaryModulator {
    constructor(val, gap = 0, inverted = false) {
        this.type = 'binary';
        this.val = val;
        this.gap = gap;
        this.inverted = inverted;
    }

    mod(d) {
        // Gap doesn't really make sense here - functionally it would be like a square with an off duty cycle. Keeping the variable incase things change
        let m = Math.floor(d / this.val) % 2;
        if(this.inverted) m = 1 - m;
        return m;
    }
}

export class StepModulator {
    // Quantized stepped levels (discrete bands at distance intervals).
    // Creates banding effect; like concentric rings.
    constructor(stepSize, numSteps, gap = 0, inverted = false) {
        this.type = 'step';
        this.stepSize = stepSize;
        this.numSteps = numSteps || 5;
        this.gap = gap;
        this.inverted = inverted;
    }
    mod(d) {
        let interval = this.stepSize + this.gap;

        let m = (d % interval);
        if(m < this.stepSize) {
            m = m / this.stepSize;
            // Quantize to numSteps levels:
            m = Math.floor(m * this.numSteps) / this.numSteps;
        }
        else m = 0;
        if(this.inverted) m = 1 - m;
        return m;
    }
}

export class SquareWaveModulator {
    // Hard on/off square wave with adjustable duty cycle.
    // Duty cycle 0.5 is the classic square wave; other values cover pulse-like patterns.
    constructor(period, dutyCycle = 0.5, gap = 0, inverted = false) {
        this.type = 'square_wave';
        this.period = period;
        this.dutyCycle = dutyCycle;
        this.gap = gap;
        this.inverted = inverted;
    }
    mod(d) {
        // Like binary, the gap doesn't really make sense here. it would just also act like a different duty cycle
        let phase = (d % this.period) / this.period;
        let m = phase < this.dutyCycle ? 1 : 0;
        if(this.inverted) m = 1 - m;
        return m;
    }
}

export class DecayModulator {
    // Efficient monotonic distance decay.
    // Kept as the single decay profile in the library.
    constructor(decayScale, gap = 0, inverted = false) {
        this.type = 'decay';
        this.decayScale = decayScale;
        this.gap = gap;
        this.inverted = inverted;
    }

    mod(d) {
        // gap doesn't make sense here for now
        let normalized = d / this.decayScale;
        let m = 1 / (1 + normalized);
        if(this.inverted) m = 1 - m;
        return m;
    }
}