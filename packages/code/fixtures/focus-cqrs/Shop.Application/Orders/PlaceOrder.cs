namespace Shop.Application.Orders;

public record PlaceOrderCommand(int CustomerId) : IRequest<int>;

public class PlaceOrderHandler : IRequestHandler<PlaceOrderCommand, int>
{
}

public class PlaceOrderValidator : AbstractValidator<PlaceOrderCommand>
{
}
