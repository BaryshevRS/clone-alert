export class CpdSuppression {
    active = false;

    addComment(text: string) {
        this.active = (this.active || text.includes('CPD-OFF')) && !text.includes('CPD-ON');
    }
}
