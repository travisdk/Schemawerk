namespace Shop.Application.Orders;

public class ShipIt : ICommand
{
}

public class Courier : IRequestHandler<ShipIt>
{
}

public class Announcer : INotificationHandler<ShipIt>
{
}

public class Timing : IPipelineBehavior<ShipIt, int>
{
}

public class OrderRules : AbstractValidator<ShipIt>
{
}
